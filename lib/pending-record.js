import { randomUUID } from "node:crypto";
import { date, label, money, validIncome } from "./records.js";

const record = value => value != null && typeof value === "object" && !Array.isArray(value);
const string = value => typeof value === "string";
const lists = ["transactions", "bondIncome", "balanceCandidates", "unmapped", "bondHoldings"];

export function isPendingRecord(data) {
  return record(data) &&
    lists.every(key => !(key in data) || (Array.isArray(data[key]) && data[key].every(record))) &&
    (!("bondBindings" in data) || (record(data.bondBindings) && Object.values(data.bondBindings).every(string))) &&
    (!("dismissedUnmapped" in data) || (Array.isArray(data.dismissedUnmapped) && data.dismissedUnmapped.every(string))) &&
    ["revision", "updatedAt", "lastSync", "lastError", "lastSyncAttempt"].every(key => data[key] == null || string(data[key]));
}

export function parsePending(raw) {
  const data = raw == null ? {} : JSON.parse(raw);
  if (!isPendingRecord(data)) throw new Error("Invalid Fidelity data");
  return data;
}

// Reads tolerate legacy staging records. Validate all rows supplied in a
// patch, including the rows left over after an atomic approval.
export function validPendingPatch(body) {
  if (!isPendingRecord(body)) return false;
  const optionalId = v => v == null || label(v, 500) || Number.isSafeInteger(v);
  const description = s => typeof s === "string" && s.length <= 8192;
  if (lists.some(key => body[key] && (body[key].length > 25000 ||
    !body[key].every(row => optionalId(row.id) && optionalId(row.accountId) && optionalId(row.simplefinId))))) return false;
  return (body.transactions || []).every(t =>
    date(t.date) && label(t.ticker, 500) && ["buy", "sell"].includes(t.side) &&
    money(t.price) && t.price >= 0 && money(t.qty) && t.qty > 0 &&
    (t.currency == null || ["USD", "BRL"].includes(t.currency)) &&
    (t.fee == null || money(t.fee)) && (!t.maturityDate || date(t.maturityDate))) &&
    validIncome(body.bondIncome || []) &&
    (body.balanceCandidates || []).every(c => ["cash", "bank-bonds"].includes(c.kind) &&
      money(c.proposed) && (c.asOf == null || date(c.asOf))) &&
    (body.unmapped || []).every(row => description(row.description) &&
      (row.date == null || date(row.date)) && (row.amount == null || money(row.amount))) &&
    (body.bondHoldings || []).every(row => description(row.description) &&
      (row.marketValue == null || money(row.marketValue)) && (!row.maturityDate || date(row.maturityDate))) &&
    Object.entries(body.bondBindings || {}).every(([key, value]) =>
      label(key, 500) && !["__proto__", "constructor", "prototype"].includes(key) && label(value, 128)) &&
    (body.dismissedUnmapped || []).every(v => label(v, 500)) &&
    (body.clearDismissedUnmapped == null || typeof body.clearDismissedUnmapped === "boolean");
}

export function updatePending(current, body) {
  if (!validPendingPatch(body) || body.expectedRevision !== (current.revision ?? null)) return null;
  const next = { ...current, revision: randomUUID(), updatedAt: new Date().toISOString() };
  for (const key of lists) if (key in body) next[key] = body[key];
  if (body.bondBindings) next.bondBindings = { ...current.bondBindings, ...body.bondBindings };
  if (body.clearDismissedUnmapped === true) next.dismissedUnmapped = [];
  else if (body.dismissedUnmapped) {
    next.dismissedUnmapped = [...new Set([...(current.dismissedUnmapped || []), ...body.dismissedUnmapped.filter(Boolean)])];
  }
  return next;
}

// The mapper used the ledger to identify existing trades. Do not publish its
// suggestions if an import or edit changed the book while the feed was loading.
const stage = `
if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
if (redis.call('GET', KEYS[2]) or '') ~= ARGV[2] then return 0 end
redis.call('SET', KEYS[1], ARGV[3])
return 1`;

export async function stagePending(redis, queueKey, previous, txKey, ledger, next) {
  return (await redis.eval(stage, 2, queueKey, txKey, previous ?? '', ledger ?? '', JSON.stringify(next))) === 1;
}

// Compare BOTH snapshots before touching either key. Losing the HTTP response
// cannot leave a partial approval, and a replay will conflict until refreshed.
const approve = `
if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
if (redis.call('GET', KEYS[2]) or '') ~= ARGV[2] then return 0 end
redis.call('MSET', KEYS[1], ARGV[3], KEYS[2], ARGV[4])
return 1`;

export async function compareAndSetApproval(redis, txKey, previous, next, pendingPatch) {
  if (!txKey.endsWith(":transactions")) return false;
  const queueKey = txKey.replace(/:transactions$/, ":fidelity-pending");
  const raw = await redis.get(queueKey);
  const pending = updatePending(parsePending(raw), pendingPatch);
  if (!pending) return false;
  return (await redis.eval(approve, 2, txKey, queueKey, previous ?? "", raw ?? "", next, JSON.stringify(pending))) === 1;
}

// Keep the newest dated snapshot per account in storage. Do not let an older
// sync, or one missing its date, roll back a known balance.
export function latestBalances(rows) {
  const latest = new Map();
  for (const row of rows) {
    if (!["cash", "bank-bonds"].includes(row.kind) || row.accountId == null || !Number.isFinite(row.proposed)) continue;
    const key = JSON.stringify([row.kind, String(row.accountId)]);
    if ((latest.get(key)?.asOf || "") <= (row.asOf || "")) latest.set(key, row);
  }
  return [...latest.values()];
}

export function consolidateBalances(rows) {
  const snapshot = latestBalances(rows);
  const result = [];
  for (const kind of ["cash", "bank-bonds"]) {
    const accounts = snapshot.filter(row => row.kind === kind);
    if (!accounts.length) continue;
    const cents = accounts.reduce((total, row) => total + Math.round(row.proposed * 100), 0);
    const asOf = accounts.map(row => row.asOf || "").sort()[0] || null;
    result.push({ id: "simplefin-" + kind, kind, proposed: cents / 100, asOf, accounts });
  }
  return result;
}

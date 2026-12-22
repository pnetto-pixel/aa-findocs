import { parseBook } from '../lib/records.js';
import { randomUUID } from "node:crypto";
import { parsePending, updatePending, latestBalances, consolidateBalances, stagePending, validPendingPatch } from "../lib/pending-record.js";
import { compareAndSet } from "../lib/redis-compare-and-set.js";
import { providerKey, providerIdentity, reconcileIncome } from "../lib/import-identity.js";
// api/fidelity-pending.js
//
// USER-authenticated staging area for Fidelity trade import (item 38 origin).
// Originally paired with a service-token scraper endpoint (api/ingest-fidelity.js,
// removed in the SimpleFin Fase 3 cleanup — see docs/plans/simplefin-fidelity-feed.md
// section 6) that wrote staged trades from a headless browser scrape. That path is gone;
// staging is now populated exclusively by ?resource=sync below (SimpleFin Bridge).
// THIS endpoint lets the authenticated feed owner read and clear that
// staging area from inside the app. Approval (merging into live transactions)
// happens client-side through the existing persist() path, so holdings sync keeps
// working unchanged.
//
// Reads/writes the `:fidelity-pending` key. Never modifies `:transactions`
// directly (only reads it, read-only, to skip rows already imported when
// deduping) and never modifies `:holdings` here.
//
//   GET     -> { transactions, bondIncome, balanceCandidates, unmapped, updatedAt, lastSync, lastError }
//   PUT     -> { transactions?, bondIncome?, balanceCandidates?, unmapped? } (partial;
//               read-modify-write, like api/transactions.js) — lets the client
//               remove approved/dismissed rows without wiping sync metadata or
//               the other arrays.
//   DELETE  -> clears the staging area (after the client has approved/discarded);
//              bondBindings and dismissedUnmapped survive as confirmed data
//
// ?resource=sync / ?resource=status route to SimpleFin feed operations (see
// docs/plans/simplefin-fidelity-feed.md) instead of adding new files under
// api/ — the Vercel Hobby plan caps a deployment at 12 Serverless Functions
// (same rationale as api/contributions-history.js's ?resource routes).
// (?resource=probe, the Fase 0 raw-payload diagnostic, was removed in the
// SimpleFin Fase 3 cleanup once the sync path proved reliable — see §6.)
//
// ?resource=sync (Fase 1, +force sep/2026): fetches SimpleFin for real, maps the payload via
// lib/simplefin-map.js, and merges the result into the `:fidelity-pending`
// staging blob (deduped against both live transactions/bondIncome and
// whatever's already staged). Admin-only (same access-URL-holder assumption —
// see docs/plans/simplefin-fidelity-feed.md §4.2). Throttled to one real
// SimpleFin fetch per SYNC_THROTTLE_MS; calls inside the window return the
// current staging state without re-fetching. `&force=1` bypasses the
// throttle — used only by the explicit "Sync Fidelity" button, never by the
// background refresh paths.
//   POST -> { ok, synced, throttled, added, addedBond, addedBalance, addedUnmapped, lastSync, lastError, nextSyncAt }
//
// ?resource=status: cheap read of sync metadata, no fetch.
//   GET -> { connected, lastSync, lastError, nextSyncAt }
//
// A SimpleFin connection returns EVERY linked institution, not just Fidelity
// (confirmed jul/2026: 22 accounts, only 1 Fidelity — 21 personal Chase/
// Capital One accounts). The response is scoped to Fidelity before mapping;
// the sync mapper also keeps its own institution filter as a second guard.
// Unrelated connection auth warnings are excluded from fresh and saved errors.

import { getRedis } from '../lib/redis.js';
import { authenticate } from '../lib/auth.js';
import {
  mapSimplefinPayload,
  computeNetQty,
  mergeStagedTrades,
} from '../lib/simplefin-map.js';
import { buildKnownBondsByDescKey } from '../lib/bond-meta.js';
import { fidelityOnlyPayload, simplefinLastError } from '../lib/simplefin-filter.js';

function pendingKeyFromAuth(auth) {
  if (!auth?.storageKey) return null;
  return auth.storageKey.replace(/:holdings$/, ':fidelity-pending');
}

function txKeyFromAuth(auth) {
  if (!auth?.storageKey) return null;
  return auth.storageKey.replace(/:holdings$/, ':transactions');
}

const SIMPLEFIN_TIMEOUT_MS = 8000;
// SimpleFin has a hard cap at 90 days (requesting exactly that got capped, per
// a warning seen in payload.errors) AND a lower "recommended" range of 45 days
// — going over 45 already produces a payload.errors advisory ("may be capped
// in the future") even though nothing is actually capped yet. Either warning
// becomes `lastError` here, which the Transactions tab and the sync heartbeat
// (Fase 3) both surface as if it were a real failure. Stay comfortably under
// the lower, "recommended" threshold so neither warning ever fires.
const SIMPLEFIN_WINDOW_DAYS = 44;
// Sync is on-demand (button click / refresh), not a cron — but throttled
// server-side for the background callers (the explicit button sends
// ?force=1 and is exempt; see handleSync) so
// a chatty client (or a user mashing the button) can't hammer the Bridge.
const SYNC_THROTTLE_MS = 6 * 60 * 60 * 1000; // 6h

// SimpleFin access URLs embed Basic Auth credentials in the userinfo part
// (https://user:pass@bridge.simplefin.org/simplefin/...). Some fetch
// implementations don't forward userinfo automatically, so extract it and
// send an explicit Authorization header against the credential-stripped URL.
function parseSimplefinUrl(raw) {
  const u = new URL(raw);
  if (u.protocol !== "https:" || !u.username || !u.password) throw new Error("Invalid feed URL");
  const username = decodeURIComponent(u.username);
  const password = decodeURIComponent(u.password);
  u.username = '';
  u.password = '';
  return {
    url: u.toString(),
    authHeader: 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64'),
  };
}

function conflict(res) {
  return res.status(409).json({ error: "Fidelity data changed. Reload before retrying." });
}

function normalizePending(pending) {
  return {
    revision: pending.revision ?? null,
    transactions: Array.isArray(pending.transactions) ? pending.transactions : [],
    bondIncome: Array.isArray(pending.bondIncome) ? pending.bondIncome : [],
    balanceCandidates: Array.isArray(pending.balanceCandidates) ? pending.balanceCandidates : [],
    unmapped: Array.isArray(pending.unmapped) ? pending.unmapped : [],
    // Bank Bonds reconciliation (item 41, fatia 1): `bondHoldings` is normal
    // sync staging (recomputed/replaced every sync, safe to discard/refresh).
    // `bondBindings` (descKey -> CUSIP) is CONFIRMED data (auto-bound or
    // manually confirmed by the user in the Bond Matching UI) — it must
    // survive DELETE (see the DELETE handler below) and is only ever merged,
    // never wholesale-replaced, by PUT.
    bondHoldings: Array.isArray(pending.bondHoldings) ? pending.bondHoldings : [],
    bondBindings:
      pending.bondBindings && typeof pending.bondBindings === 'object' && !Array.isArray(pending.bondBindings)
        ? pending.bondBindings
        : {},
    // `dismissedUnmapped` (simplefinId tombstones) is CONFIRMED data, same
    // category as bondBindings: it records rows the user explicitly dismissed
    // (sep/2026 bugfix). Before it existed, Dismiss only removed the row from
    // `unmapped`, and the very next sync re-mapped the same SimpleFin
    // transaction and appended it again — the dedupe below compares against
    // what is currently staged, and a dismissed row is by definition no
    // longer staged. The user reported 18 rows coming back "toda vez que
    // roda". It must survive DELETE and is only ever merged, never replaced.
    dismissedUnmapped: Array.isArray(pending.dismissedUnmapped)
      ? pending.dismissedUnmapped.filter((id) => typeof id === 'string' && id)
      : [],
    updatedAt: pending.updatedAt || null,
    lastSync: pending.lastSync || null,
    lastError: simplefinLastError(pending.lastError),
    lastSyncAttempt: pending.lastSyncAttempt || null,
  };
}

// Stable key for a staged bond holding: its descKey when the description
// parsed (extractBondMeta), else a normalized-raw-description fallback so
// holdings SimpleFin describes in an unexpected format can still be upserted
// across syncs and manually bound in the UI (rather than silently dropped or
// duplicated every 6h).
function bondHoldingKey(h) {
  if (h.descKey) return h.descKey;
  return `raw:${String(h.description || '').trim().toUpperCase().replace(/\s+/g, ' ')}`;
}

async function handleStatus(req, res, auth) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const pendingKey = pendingKeyFromAuth(auth);
  if (!pendingKey) {
    return res.status(500).json({ error: 'No storage key derived' });
  }
  let redis;
  try {
    redis = getRedis();
  } catch (err) {
    return res.status(503).json({ error: 'Storage unavailable' });
  }
  const pending = normalizePending(parsePending(await redis.get(pendingKey)));
  const nextSyncAt = pending.lastSyncAttempt
    ? new Date(new Date(pending.lastSyncAttempt).getTime() + SYNC_THROTTLE_MS).toISOString()
    : null;
  return res.status(200).json({
    ok: true,
    connected: !!process.env.SIMPLEFIN_ACCESS_URL,
    lastSync: pending.lastSync,
    lastError: pending.lastError,
    nextSyncAt,
  });
}

async function handleSync(req, res, auth) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const pendingKey = pendingKeyFromAuth(auth);
  const txKey = txKeyFromAuth(auth);
  if (!pendingKey || !txKey) {
    return res.status(500).json({ error: 'No storage key derived' });
  }

  let redis;
  try {
    redis = getRedis();
  } catch (err) {
    return res.status(503).json({ error: 'Storage unavailable' });
  }

  const previous = await redis.get(pendingKey);
  const pending = normalizePending(parsePending(previous));

  // Throttle: at most one real SimpleFin fetch per SYNC_THROTTLE_MS. Calls
  // inside the window return the current staging state without re-fetching —
  // polite to the Bridge, and the background callers can fire freely.
  //
  // `?force=1` opts out (sep/2026). The throttle exists to keep the automatic
  // callers -- "Refresh all" and the Bank Bonds "Refresh price" button, both
  // via src/App.jsx syncFidelityAndFetchCandidates -- from hitting the Bridge
  // on every page interaction. But it also silently no-op'd the EXPLICIT
  // "Sync Fidelity" button, which is the one case where the user is asking
  // for fresh data right now and a stale answer is the wrong one (e.g. after
  // making a trade, or after a deploy that changes how rows are mapped).
  // Only that button passes force; every background path keeps the 6h window.
  // Still admin-only (gated above), so this is not a public fetch trigger.
  const force = req.query?.force === '1' || req.query?.force === 'true';
  if (!force && pending.lastSyncAttempt) {
    const elapsed = Date.now() - new Date(pending.lastSyncAttempt).getTime();
    if (elapsed < SYNC_THROTTLE_MS) {
      return res.status(200).json({
        ok: true,
        synced: false,
        throttled: true,
        added: 0,
        addedBond: 0,
        addedBalance: 0,
        addedUnmapped: 0,
        addedBondBindings: 0,
        lastSync: pending.lastSync,
        lastError: pending.lastError,
        nextSyncAt: new Date(new Date(pending.lastSyncAttempt).getTime() + SYNC_THROTTLE_MS).toISOString(),
        totalPending: pending.transactions.length,
      });
    }
  }

  const rawUrl = process.env.SIMPLEFIN_ACCESS_URL;
  if (!rawUrl) {
    return res.status(503).json({ error: 'Feed unavailable. Check the connection.' });
  }

  let url, authHeader;
  try {
    ({ url, authHeader } = parseSimplefinUrl(rawUrl));
  } catch {
    return res.status(500).json({ error: 'Invalid feed configuration.' });
  }

  const raw = await redis.get(txKey);
  let live;
  try { live = parseBook(raw, 'transactions'); }
  catch { return res.status(503).json({ error: 'Cannot verify existing transactions.' }); }
  const { transactions: liveTx, bondIncome: liveBond } = live;
  const startDate = Math.floor((Date.now() - SIMPLEFIN_WINDOW_DAYS * 24 * 60 * 60 * 1000) / 1000);
  const accountsUrl = `${url.replace(/\/+$/, '')}/accounts?start-date=${startDate}`;

  const attemptAt = new Date().toISOString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SIMPLEFIN_TIMEOUT_MS);

  let payload;
  let fetchError = null;
  try {
    const upstream = await fetch(accountsUrl, {
      headers: { Authorization: authHeader },
      signal: controller.signal,
      redirect: "error",
    });
    if (!upstream.ok) {
      fetchError = `SimpleFin returned HTTP ${upstream.status}`;
    } else {
      payload = await upstream.json();
    }
  } catch (err) {
    fetchError = err.name === 'AbortError' ? 'SimpleFin request timed out' : 'SimpleFin fetch failed';
  } finally {
    clearTimeout(timeout);
  }

  if (fetchError) {
    // Persist the attempt + error so the throttle applies even to failures
    // (never hammer a slow/down Bridge) and ?resource=status can surface it.
    const failure = { ...pending, revision: randomUUID(), lastError: fetchError, lastSyncAttempt: attemptAt };
    if (!(await compareAndSet(redis, pendingKey, previous, JSON.stringify(failure)))) return conflict(res);
    return res.status(502).json({ error: fetchError });
  }

  // Drop unrelated account data immediately; the mapper retains its own guard.
  payload = fidelityOnlyPayload(payload);

  // Live transactions and income are read only. The queue write checks this revision again.
  const knownBondsByDescKey = buildKnownBondsByDescKey(liveTx);
  // Net qty per ticker from the user's own live transactions, forwarded to
  // reconcileTrades (via mapSimplefinPayload) as the known-position baseline
  // a holdings-snapshot delta is measured against (see lib/simplefin-map.js
  // reconcileTrades).
  const netQtyByTicker = computeNetQty(liveTx);
  // `pending.bondBindings` (descKey -> CUSIP) is confirmed data that survives
  // DELETE — it carries the binds the user made by picking a CUSIP on a
  // staged INTEREST row. Feeding it back into the mapper is what makes that
  // decision stick: the same bond's next coupon payment resolves to the real
  // CUSIP server-side instead of being staged as an unresolved issuer name
  // again (jul/2026 — the pick used to be applied to one event and forgotten).
  const mapped = mapSimplefinPayload(payload, {
    knownBondsByDescKey,
    netQtyByTicker,
    bondBindings: pending.bondBindings,
    // Raw array (not the aggregated netQtyByTicker map), so reconcileTrades
    // can apply its "already recorded" coverage rule and its
    // already-live-by-id guard (see lib/simplefin-map.js reconcileTrades).
    liveTransactions: liveTx,
  });
  // Staged trades are DERIVED state, not an append-only log (sep/2026
  // bugfix): mergeStagedTrades drops every staged row this sync could have
  // re-derived (its id was seen among this sync's trade-description rows, or
  // it is one of the always-recomputed sfbond-buy: kinds, or a leftover
  // sfstock-delta: row from before that estimate path was removed) and
  // replaces it with whatever `mapped.transactions` produced for it this
  // time -- otherwise a stale multi-row snapshot-delta split (see
  // reconcileTrades) never gets corrected once one of its sibling rows is
  // recognized as already-live, and the sync reports "+0 trades" forever
  // even though the staged rows are wrong. See lib/simplefin-map.js
  // mergeStagedTrades for the full rationale.
  const { transactions: pendingTx, added } = mergeStagedTrades(pending.transactions, mapped.transactions, {
    liveTx,
    seenTradeSourceIds: mapped.seenTradeSourceIds,
    seenProviderKeys: mapped.seenProviderKeys,
  });

  const { rows: pendingBond, added: addedBond } = reconcileIncome(pending.bondIncome, liveBond, mapped.bondIncome);
  const pendingBalance = latestBalances([...pending.balanceCandidates, ...mapped.balanceCandidates]);
  const addedBalance = pendingBalance.filter(c => !pending.balanceCandidates.some(p => p.id === c.id)).length;

  // Re-derive only reviews whose provider row was actually seen this run.
  // A resolved trade must not leave a permanent warning behind. Preserve
  // unrelated, older and ID-less items, and respect explicit dismissals.
  const identify = providerIdentity([...pending.unmapped, ...liveTx, ...mapped.unmapped, ...mapped.tradeSources]);
  const previouslyVisible = new Set(pending.unmapped.map(identify).filter(Boolean));
  const dismissed = new Set(pending.dismissedUnmapped);
  const recorded = new Set(liveTx.map(identify).filter(Boolean));
  const pendingUnmapped = pending.unmapped.filter(row => {
    const key = identify(row);
    if (!key) return true;
    return !recorded.has(key) && !mapped.seenProviderKeys.has(key);
  });
  const visible = new Set(pendingUnmapped.map(identify).filter(Boolean));
  let addedUnmapped = 0;
  for (const row of mapped.unmapped) {
    const key = identify(row);
    if (row.simplefinId && dismissed.has(row.simplefinId)) continue;
    if (key && (dismissed.has(key) || visible.has(key) || recorded.has(key))) continue;
    if (key) visible.add(key);
    pendingUnmapped.push(row);
    if (!previouslyVisible.has(key)) addedUnmapped++;
  }

  // Bond holdings staging — normal upsert-by-key, same pattern as
  // balanceCandidates (a snapshot, not a growing log): a re-sync refreshes
  // the description/market value instead of accumulating stale duplicates.
  const bondHoldingsByKey = new Map(pending.bondHoldings.map((h) => [JSON.stringify([h.accountId, bondHoldingKey(h)]), h]));
  for (const h of mapped.bondHoldings) {
    bondHoldingsByKey.set(JSON.stringify([h.accountId, bondHoldingKey(h)]), h);
  }
  const pendingBondHoldings = [...bondHoldingsByKey.values()];

  // Bond bindings auto-bind: for every staged holding whose description
  // parsed to a descKey, check whether the user already has a Bank Bonds buy
  // transaction for that exact issuer+coupon+maturity (knownBondsByDescKey,
  // built above from live transactions). When it does, the binding is
  // unambiguous — auto-confirm it so the "Bond Matching" UI only ever asks
  // the user about the holdings that genuinely lack a resolvable buy (the
  // 7 older, pre-CUSIP-metadata bonds this feature exists for). Never
  // overwrites an existing binding (manual or automatic) already confirmed.
  const bondBindings = { ...pending.bondBindings };
  let addedBondBindings = 0;
  for (const h of mapped.bondHoldings) {
    if (!h.descKey) continue;
    if (bondBindings[h.descKey]) continue;
    const cusip = knownBondsByDescKey.get(h.descKey);
    if (cusip) {
      bondBindings[h.descKey] = cusip;
      addedBondBindings++;
    }
  }

  const updatedAt = new Date().toISOString();
  const next = {
    revision: randomUUID(),
    transactions: pendingTx,
    bondIncome: pendingBond,
    balanceCandidates: pendingBalance,
    unmapped: pendingUnmapped,
    bondHoldings: pendingBondHoldings,
    bondBindings,
    dismissedUnmapped: pending.dismissedUnmapped,
    updatedAt,
    lastSync: updatedAt,
    lastError: simplefinLastError(payload.errors),
    lastSyncAttempt: attemptAt,
  };
  if (!validPendingPatch(next)) return res.status(502).json({ error: 'Could not verify the imported records.' });
  if (!await stagePending(redis, pendingKey, previous, txKey, raw, next)) return conflict(res);

  return res.status(200).json({
    ok: true,
    synced: true,
    throttled: false,
    added,
    addedBond,
    addedBalance,
    addedUnmapped,
    addedBondBindings,
    lastSync: next.lastSync,
    lastError: next.lastError,
    nextSyncAt: new Date(new Date(attemptAt).getTime() + SYNC_THROTTLE_MS).toISOString(),
    totalPending: pendingTx.length,
  });
}

export default async function handler(req, res) {
  res.setHeader?.("Cache-Control", "private, no-store");
  const auth = await authenticate(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  if (!auth.feedOwner) return res.status(403).json({ error: "Feed owner only" });
  try {
    if (req.query?.resource === "status") return await handleStatus(req, res, auth);
    if (req.query?.resource === "sync") return await handleSync(req, res, auth);
    const pendingKey = pendingKeyFromAuth(auth);
    if (!pendingKey) return res.status(500).json({ error: "Storage unavailable" });
    const redis = getRedis();
    const previous = await redis.get(pendingKey);
    const pending = normalizePending(parsePending(previous));
    if (req.method === "GET") {
      // A queue staged by a previous version must also be safe before the
      // next live sync. Reads never mutate the ledger or staging revision.
      if (pending.bondIncome.length || pending.unmapped.length) {
        const book = parseBook(await redis.get(txKeyFromAuth(auth)), "transactions");
        pending.bondIncome = reconcileIncome(pending.bondIncome, book.bondIncome).rows;
        const identity = providerIdentity([...pending.unmapped, ...book.transactions]);
        const approved = new Set(book.transactions.map(identity).filter(Boolean));
        pending.unmapped = pending.unmapped.filter(row => !approved.has(identity(row)));
      }
      return res.status(200).json({ ok: true, ...pending, balanceCandidates: consolidateBalances(pending.balanceCandidates) });
    }
    if (req.method === "PUT" || req.method === "DELETE") {
      const body = req.body;
      if (!validPendingPatch(body) || !("expectedRevision" in body)) return res.status(400).json({ error: "Invalid queue records or missing revision" });
      const cleared = req.method === "DELETE";
      const next = cleared ? updatePending({
        revision: pending.revision, bondBindings: pending.bondBindings, dismissedUnmapped: pending.dismissedUnmapped,
      }, { expectedRevision: body.expectedRevision }) : updatePending(pending, body);
      if (!next || !(await compareAndSet(redis, pendingKey, previous, JSON.stringify(next)))) return conflict(res);
      return res.status(200).json({ ok: true, cleared, revision: next.revision });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: 'Internal error' });
  }
}

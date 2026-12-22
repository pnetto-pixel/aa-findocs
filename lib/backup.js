import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { object, label, money, date, month, parseBook, nextTimestamp, validIncome } from './records.js';
import { validPendingPatch } from './pending-record.js';
import { isPlanningRecord } from './planning.js';
import { validatePreferencePatch } from '../src/lib/rebalanceBudget.js';
import { validateImportedTaxLinks } from '../src/lib/taxLinkGuards.js';

const pending = 'fidelity-pending';
const preferences = 'holdings-preferences:v1';
const contributions = 'contributions-history';
const netWorth = 'networth-history';
const sections = ['holdings', 'transactions', contributions, netWorth, 'alerts-read', preferences, 'planning', pending];
const fits = backup => Buffer.byteLength(JSON.stringify(backup), 'utf8') <= 3_900_000;

function check(value) {
  if (!value) throw new Error('Invalid backup record');
}
const timestamp = value => label(value, 64) && Number.isFinite(Date.parse(value));
const scalar = value => value === null || typeof value === 'boolean' ||
  (typeof value === 'string' && value.length <= 8192) || money(value);

// Only carry fields in the persisted domain model. Provider diagnostics,
// rawFields, caches, session identifiers and provider errors stay out of files.
function select(row, names) {
  check(object(row));
  const value = {};
  for (const name of names.split(' ')) {
    if (!Object.hasOwn(row, name)) continue;
    check(scalar(row[name]));
    value[name] = row[name];
  }
  return value;
}
function dictionary(value, test) {
  check(object(value) && Object.entries(value).every(([key, item]) =>
    label(key, 500) && !['__proto__', 'constructor', 'prototype'].includes(key) && test(item)));
  return value;
}
const identity = 'id accountId accountName source simplefinId createdAt';
function holding(row) {
  const result = select(row, identity + ' ticker name type assetClass assetClassOverride assetClassMixed qty price target previousClose currency market originalCurrency originalPrice originalPreviousClose fxRate lastUpdated manualMode manualCurrency manualPrice manualValue simplefinSyncedAt marketValueOverride marketValueOverrideAsOf bondMarketValuesAsOf fromCSVImport derivedFromTransactions costBasis purchaseMinimumUSD purchaseIncrementUSD notes');
  if (row.bondMarketValues != null) result.bondMarketValues = dictionary(row.bondMarketValues, money);
  return result;
}
function trade(row) {
  const result = select(row, identity + ' date side ticker assetClass qty price currency fee fees notes couponRate maturityDate shortName couponFreq bondType redemption syncedBond harvestSale harvestRebuySaleId splitDate splitAdjusted originalQty originalPrice fxRate effectiveFxRate reconciledFromDelta reconciledFromTransaction descKey');
  if (row.harvestLots != null) result.harvestLots = row.harvestLots.map(lot => select(lot, 'buyId qty'));
  if (row.harvestRebuySaleIds != null) {
    check(Array.isArray(row.harvestRebuySaleIds) && row.harvestRebuySaleIds.every(id => label(id, 300) || Number.isSafeInteger(id)));
    result.harvestRebuySaleIds = row.harvestRebuySaleIds;
  }
  for (const key of ['fxRate', 'effectiveFxRate']) if (result[key] != null) check(money(result[key]) && result[key] > 0);
  return result;
}
function income(row) {
  const result = select(row, identity + ' date ticker amount kind currency notes descKey');
  if (result.kind != null) check(['interest', 'dividend', 'tax'].includes(result.kind));
  return result;
}
function queue(row) {
  check(validPendingPatch(row));
  const result = select(row, 'revision updatedAt lastSync lastSyncAttempt');
  result.transactions = (row.transactions || []).map(trade);
  result.bondIncome = (row.bondIncome || []).map(income);
  // Pending redemptions can still carry an issuer description instead of a symbol.
  check(result.transactions.every(tx => date(tx.date) && label(tx.ticker, 500) &&
    ['buy', 'sell'].includes(tx.side) && money(tx.qty) && tx.qty > 0 && money(tx.price) &&
    (tx.currency == null || ['USD', 'BRL'].includes(tx.currency))));
  check(validIncome(result.bondIncome));
  result.balanceCandidates = (row.balanceCandidates || []).map(item => {
    check(['cash', 'bank-bonds'].includes(item.kind) && money(item.proposed));
    return select(item, identity + ' kind proposed asOf');
  });
  result.unmapped = (row.unmapped || []).map(item => {
    check(typeof item.description === 'string' && (item.amount == null || money(item.amount)));
    return select(item, identity + ' date description amount reason reviewTradeId');
  });
  result.bondHoldings = (row.bondHoldings || []).map(item => {
    check(typeof item.description === 'string' && (item.marketValue == null || money(item.marketValue)));
    return select(item, identity + ' description marketValue descKey couponRate maturityDate shortName');
  });
  result.bondBindings = dictionary(row.bondBindings || {}, v => label(v, 128));
  result.dismissedUnmapped = row.dismissedUnmapped || [];
  return result;
}
function monthlyHistory(name, data) {
  const entries = data.history ?? data;
  check(object(entries));
  return Object.fromEntries(Object.entries(entries).map(([key, snapshot]) => {
    check(month(key) && object(snapshot) && timestamp(snapshot.savedAt));
    if (name === netWorth) {
      check(money(snapshot.value) && snapshot.value >= 0);
      return [key, select(snapshot, 'value savedAt revision')];
    }
    const result = select(snapshot, 'monthlyFixed dividends dellSale dellSaleMode planTotal invested savedAt planRevision planComplete dividendAmountAvailable');
    check(money(result.planTotal) && money(result.invested));
    for (const key of ['monthlyFixed', 'dividends', 'dellSale']) check(result[key] == null || money(result[key]));
    for (const key of ['planComplete', 'dividendAmountAvailable']) check(result[key] == null || typeof result[key] === 'boolean');
    if (result.dellSaleMode != null) check(['manual', 'previous-month'].includes(result.dellSaleMode));
    result.extras = (snapshot.extras ?? []).map(item => {
      check(typeof item.name === 'string' && money(item.amount));
      return select(item, 'name amount');
    });
    return [key, result];
  }));
}

// Export also runs all restore checks. Never offer a file we cannot restore.
function normalize(name, data) {
  if (data === null) return null;
  if (name === 'holdings' || name === 'transactions') {
    const book = parseBook(JSON.stringify(data), name);
    if (name === 'holdings') return { holdings: book.holdings.map(holding), savedAt: book.savedAt };
    const transactions = book.transactions.map(trade);
    check(!validateImportedTaxLinks(transactions));
    return { transactions, savedAt: book.savedAt, bondIncome: book.bondIncome.map(income),
      splitEvents: book.splitEvents.map(row => select(row, 'id ticker date numerator denominator status appliedAt')) };
  }
  check(object(data));
  if (name === pending) return queue(data);
  if (name === 'planning') { check(isPlanningRecord(data)); return data; }
  if (name === preferences) {
    const prefs = validatePreferencePatch(data.preferences);
    check(label(data.revision, 64) && prefs && (prefs.budgetMode !== 'cash' || prefs.fundingSource === 'cash'));
    return { revision: data.revision, preferences: prefs };
  }
  if (name === 'alerts-read') {
    check(timestamp(data.savedAt) && Array.isArray(data.readIds) && data.readIds.length <= 200 &&
      data.readIds.every(item => label(item, 512)));
    return { readIds: data.readIds, savedAt: data.savedAt };
  }
  return monthlyHistory(name, data);
}

function validate(backup, auth) {
  check(object(backup) && Object.keys(backup).length === 4 && backup.schemaVersion === 1 &&
    backup.accountId === auth.accountId && timestamp(backup.exportedAt) && object(backup.records) &&
    Object.keys(backup.records).length === sections.length && fits(backup));
  for (const key of sections) {
    check(Object.hasOwn(backup.records, key));
    const record = backup.records[key];
    if (key === pending && !auth.feedOwner) check(record === null);
    check(isDeepStrictEqual(normalize(key, record), record));
  }
}

function renew(name, data, current) {
  if (data === null) return null;
  if (name === 'planning' || name === preferences) return { ...data, revision: randomUUID() };
  if (name === pending) return { ...data, revision: randomUUID(), updatedAt: nextTimestamp(current?.updatedAt) };
  if (name === contributions || name === netWorth) {
    return Object.fromEntries(Object.entries(data).map(([month, value]) => [month, {
      ...value, ...(name === contributions ? { planRevision: randomUUID() } : {}),
      ...(name === netWorth && value.revision ? { revision: randomUUID() } : {}),
      savedAt: nextTimestamp(current?.[month]?.savedAt),
    }]));
  }
  return { ...data, savedAt: nextTimestamp(current?.savedAt) };
}

// The client previews a single MGET snapshot. Compare those exact bytes on
// all keys before a single multi-key write, including absent keys.
const restore = [
  'local writes, removals = {}, {}',
  'for i, key in ipairs(KEYS) do',
  '  if (redis.call("GET", key) or "") ~= ARGV[i] then return 0 end',
  '  local next = ARGV[#KEYS+i]',
  '  if next == "" then table.insert(removals, key)',
  '  else table.insert(writes, key) table.insert(writes, next) end',
  'end',
  'if #writes > 0 then redis.call("MSET", unpack(writes)) end',
  'if #removals > 0 then redis.call("DEL", unpack(removals)) end',
  'return 1',
].join('\n');

export async function handleBackup(req, res, auth, redis) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!auth?.ok || !label(auth.accountId) || !auth.storageKey?.endsWith(':holdings')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!['GET', 'POST', 'PUT'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed.' });
  if (req.method !== 'GET') {
    try {
      validate(req.body?.backup, auth);
      if (req.method === 'POST') {
        check(req.body.action === 'validate');
        return res.status(200).json({ ok: true });
      }
      check(typeof req.body.expectedRevision === 'string' && /^[a-f0-9]{64}$/.test(req.body.expectedRevision));
    } catch {
      return res.status(400).json({ error: 'This backup is invalid, incomplete or belongs to another account.' });
    }
  }
  const active = sections.filter(key => key !== pending || auth.feedOwner);
  const keys = active.map(key => auth.storageKey.replace(/:holdings$/, ':' + key));
  try {
    const raw = await redis.mget(...keys);
    check(Array.isArray(raw) && raw.length === keys.length);
    const revision = createHash('sha256').update(JSON.stringify([auth.accountId, raw])).digest('hex');
    const conflict = () => res.status(409).json({ error: 'Records changed. Preview the restore again.' });
    if (req.method === 'PUT' && revision !== req.body.expectedRevision) return conflict();
    const records = { [pending]: null };
    active.forEach((key, i) => {
      check(raw[i] === null || typeof raw[i] === 'string');
      const data = raw[i] === null ? null : JSON.parse(raw[i]);
      check(raw[i] === null || data !== null);
      records[key] = normalize(key, key==="alerts-read" && Array.isArray(data) ? { readIds:data, savedAt:new Date(0).toISOString() } : data);
    });
    const backup = { schemaVersion: 1, accountId: auth.accountId, exportedAt: new Date().toISOString(), records };
    if (!fits(backup)) return res.status(413).json({ error: 'This account exceeds the backup size limit.' });
    if (req.method === 'GET') return res.status(200).json({ revision, backup });
    const next = active.map(key => {
      const value = renew(key, req.body.backup.records[key], records[key]);
      return value === null ? '' : JSON.stringify(value);
    });
    if (await redis.eval(restore, keys.length, ...keys, ...raw.map(v => v ?? ''), ...next) !== 1) return conflict();
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(503).json({ error: 'Could not verify the stored records. Reload before trying again.' });
  }
}

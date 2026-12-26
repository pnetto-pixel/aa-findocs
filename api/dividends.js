// api/dividends.js
// POST { transactions }
// Fetches US dividend history from Yahoo Finance (primary, keyless) with Finnhub as
// fallback for tickers Yahoo returns null/empty for (e.g. ADRs like VALE).
// Yahoo provides the EX-DIVIDEND date and per-share amount — that is the correct
// date for share-entitlement (you must hold before the ex-date to earn the dividend).
// But the cash actually lands on the PAY date, which Yahoo does NOT provide. We enrich
// each event with the pay date from Polygon.io (v3/reference/dividends), matched by
// ex-date, and store it as the event `date` so monthly buckets line up with brokerage
// statements. Finnhub (/stock/dividend) already includes payDate so Polygon is skipped
// for Finnhub-sourced events. (Nasdaq's api was tried first but Akamai blocks Vercel's
// datacenter IPs with a 403; Polygon is a server-friendly keyed API that works from cloud.)
//
// Polygon free tier is 5 req/min, so pay dates are cached PER TICKER in Redis (dividend
// dates are immutable historical facts) and only a few cold tickers are fetched per
// request — over a couple of loads every ticker warms up and the rate limit never bites.
// Qty is always computed at the ex-date; if Polygon lacks coverage for a ticker (common
// for ADRs filing 20-F, e.g. TSM), we ALSO try Finnhub's /stock/dividend payDate field
// as a second-opinion source (lazy, once per cold ticker, cached separately — see
// `fetchFinnhubPayDates`/`loadFinnhubPayDateRows` below). Only if BOTH Polygon and
// Finnhub fail to resolve a pay date, the event's actual pay date is unknown, so it is
// EXCLUDED from `events`/totals entirely (see v12 below) rather than shown against a
// guessed ex-date — the ex-date has almost always already passed, so treating it as the
// received date silently overcounted income that hadn't actually landed yet.
// BRA Stocks is included in AUTO_CLASSES so US-listed tickers (e.g. VALE, a NYSE ADR)
// that are tagged "BRA Stocks" are still fetched — isBrazilianTicker gates out B3 tickers.
// Cache: Redis, versioned, TTL until next US market close.
//
// Foreign tax withheld on ADR dividends (Fidelity's separate "FOREIGN TAX PAID" row,
// e.g. TSM/VALE) is returned as its own top-level `foreignTax` array — NOT merged into
// `events` — so the dividend event's totalReceived always stays the gross amount
// Fidelity reported, and existing consumers of `events` (KPIs, Income History chart,
// Position Dividends) are unaffected. The UI decides per-view how to net gross/tax/net.
//
// PENDING PRODUCTION VALIDATION: the Finnhub payDate lookup added in v8 (fix for TSM/ADR
// pay dates falling back to ex-date) has not been exercised against real Finnhub responses
// in this dev environment — the sandbox blocks outbound requests to finnhub.io by network
// policy, same as the existing pending-validation status for the Yahoo/Polygon/Nasdaq
// integrations documented in docs/CONTEXT.md ("Pendência de validação em produção"). Watch
// `meta.payDatesResolvedViaFinnhub` after deploy to confirm real-world coverage.

import { reconcileDividendPayments } from '../lib/dividend-reconciliation.js';
import { KNOWN_PAYMENTS } from '../lib/dividend-known-payments.js';
import { getRedis } from '../lib/redis.js';
import { authenticate } from '../lib/auth.js';
import { portfolioDigest } from '../lib/portfolio-cache.js';

// v12: Events whose pay date could not be resolved by either Polygon or Finnhub (i.e.
//      would have been flagged `payDateUncertain: true`) are now EXCLUDED from `events`
//      and totals instead of being counted as received income against a guessed
//      ex-date. The ex-date almost always precedes today, so the existing future-date
//      guard never caught these, and they silently overcounted income before the real
//      cash landed. Confirmed against a real Fidelity statement (June 2026): REXR
//      $118.76, STAG $84.20, NKE $22.14, TSM $8.59 (~$233.69 total) do not appear in the
//      statement because the actual pay date falls in a later month (July, or October
//      for TSM). New `meta.payDateUncertainSkipped` counter for telemetry.
// v11: "Today" for the future-pay-date guard now uses the client's local calendar
//      day (body.todayISO) instead of the server's UTC clock — fixes dividends
//      appearing as already-received hours early for negative-offset timezones
//      (US Central, Brazil, etc). Falls back to server UTC if the client omits it.
// v10: New top-level `foreignTax` array — Fidelity-imported "FOREIGN TAX PAID" rows
//      (ADR withholding, e.g. TSM/VALE), kept separate from `events` (dividend income
//      stays gross, unchanged) so the UI can show gross/tax/net without double-counting.
// v9: Fidelity-imported dividend events now carry a derived amountPerShare/qtyHeld
//     (qty read off the transaction log as of the event date, amount back-computed from
//     the exact Fidelity total) instead of always null — UI can show $/share and qty for
//     every row, not just API-reconstructed ones.
// v8: Finnhub payDate lookup added as a second opinion when Polygon has no matching row
//     for an ex-date (fixes ADRs like TSM showing ex-date instead of pay date). Events
//     that still can't resolve a pay date after both sources are tried are flagged
//     `payDateUncertain: true` instead of silently showing the ex-date as fact.
// v7: per-(ticker,month) de-dupe instead of per-ticker skip — a partial Fidelity import
//     (e.g. only June) no longer erases that ticker's API dividends for other months (e.g. May).
// v6: Fidelity-imported dividend events (bondIncome kind=dividend) bypass Yahoo/Finnhub entirely.
// v5: Finnhub fallback for Yahoo-empty tickers (e.g. VALE ADR); stale empty results busted.
// v4: future-pay-date dividends now excluded (was: included as received income).
// v3: pay dates now sourced from Polygon (was Nasdaq in v2, ex-date in v1).
// v13: reconcile equal broker/API payments across month-boundary posting dates.
// v18: match broker credits payment by payment, require the purchase before the
//      ex-date, and report which payments are unconfirmed (`meta.coverage`).
//      v19: fill gaps with known public payments (delisted tickers, missing pay dates).
const CACHE_VERSION = 'v19';
const TIMEOUT_MS = 12000;
// Max day gap when matching a Yahoo ex-date to a Polygon row's ex-date (sources can differ ±1d).
const EX_DATE_MATCH_TOLERANCE_DAYS = 5;
// Per-ticker pay-date cache (immutable facts) — refetched weekly to pick up new dividends.
const PAYDATE_CACHE_VERSION = 'v1';
const PAYDATE_CACHE_TTL_SECONDS = 7 * 24 * 3600;
// A successful lookup that still lacks an ex-date is not repeated for a while, so
// tickers the source does not cover cannot use up the budget of the others.
const PAYDATE_RECHECK_SECONDS = 6 * 3600;
// Most payments land within weeks of the ex-date. Until then an unknown pay date
// means "not paid yet" rather than a gap in the history.
const PAYMENT_GRACE_DAYS = 45;
// Polygon free tier ≈ 5 req/min. Warm at most this many cold tickers per request (burst).
const MAX_FRESH_PAYDATE_FETCHES = 5;
// Short TTL for a partial result (some pay dates still cold) — was not being cached at
// all before, so every request from a portfolio with >MAX_FRESH_PAYDATE_FETCHES cold
// tickers re-ran the full Yahoo/Finnhub/Polygon pipeline. A short-lived cache still lets
// the next request warm a few more cold tickers (the response includes payDatesWarm:
// false so callers know it may be incomplete), without redoing all the work within the
// same short window (e.g. two tab visits a minute apart, or the App.jsx warm-up + first
// tab visit).
const PARTIAL_CACHE_TTL_SECONDS = 300;
// Separate per-ticker cache for Finnhub-sourced pay dates (different source, different
// coverage than Polygon — must not be conflated with payDateCacheKey). Finnhub free tier
// is ~60 req/min, much more permissive than Polygon's 5/min, but we still cache since
// dividend dates are immutable public facts and this is only consulted lazily (once per
// ticker whose first Yahoo event doesn't resolve via Polygon).
const FINNHUB_PAYDATE_CACHE_VERSION = 'v1';
const FINNHUB_PAYDATE_CACHE_TTL_SECONDS = 7 * 24 * 3600;

// Asset classes where we auto-fetch dividends via Yahoo (US tickers only).
// BRA Stocks is included so US-listed tickers (e.g. VALE NYSE ADR) tagged "BRA Stocks" still
// get dividend data — isBrazilianTicker gates out actual B3 tickers (e.g. VALE3).
// Unallocated USD is included so tickers not yet reclassified still receive dividend data.
const AUTO_CLASSES = new Set(['Stocks', 'Real Estate', 'Alternative', 'Bonds', 'BRA Stocks', 'Unallocated USD']);

const CUSIP_RX = /^(?=.*\d)[0-9A-Z]{9}$/i;

function isBrazilianTicker(t) {
  return /^[A-Z]{4}\d{1,2}$/i.test(t);
}

function cacheKey(auth, txsHash) {
  if (!auth?.storageKey) return null;
  return auth.storageKey.replace(/:holdings$/, `:dividends:${CACHE_VERSION}:${txsHash}`);
}

// Per-ticker pay-date cache key is global (not per-user) — dividend dates are public facts.
function payDateCacheKey(ticker) {
  return `dividends:paydates:${PAYDATE_CACHE_VERSION}:${ticker.toUpperCase()}`;
}

// Separate global cache for Finnhub-sourced pay dates — distinct source from Polygon,
// deliberately not sharing a key so a Polygon miss/hit doesn't shadow a Finnhub result.
function finnhubPayDateCacheKey(ticker) {
  return `dividends:paydates:finnhub:${FINNHUB_PAYDATE_CACHE_VERSION}:${ticker.toUpperCase()}`;
}

// Store only public per-share amounts and known payment dates. Expiration of
// the refresh caches must not discard previously resolved historical payments.
function dividendHistoryKey(ticker) {
  return `dividends:history:v1:${ticker.toUpperCase()}`;
}

async function loadDividendHistory(redis, ticker) {
  const rows = await redis.hgetall(dividendHistoryKey(ticker)).catch(() => ({}));
  const history = new Map();
  for (const [exDate, value] of Object.entries(rows)) {
    try {
      const payments = JSON.parse(value).filter(({ payDate, amount }) => payDate && Number.isFinite(amount) && amount > 0);
      if (payments.length) history.set(exDate, payments);
    } catch {
      // An unreadable row should not hide other payments for this ticker.
    }
  }
  return history;
}


function secondsUntilNextMarketClose() {
  const now = Date.now();
  const MS_PER_DAY = 86400000;
  const todayMidnight = now - (now % MS_PER_DAY);
  const todayClose = todayMidnight + 21 * 3600000; // ~21:00 UTC = 4 PM ET
  const next = now < todayClose ? todayClose : todayClose + MS_PER_DAY;
  return Math.max(1800, Math.round((next - now) / 1000));
}

async function fetchWithTimeout(url, options = {}, ms = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// Returns [{date:"YYYY-MM-DD", amount}] sorted asc, null on failure, or
// UNKNOWN_SYMBOL when Yahoo answers that it has no such ticker.
const UNKNOWN_SYMBOL = 'unknown-symbol';
async function fetchYahooDividends(ticker) {
  // Yahoo writes share classes with a dash (BRK-B), brokers with a dot (BRK.B).
  const url =
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker.replace(/\./g, '-'))}` +
    `?range=10y&interval=1d&events=div`;
  try {
    const r = await fetchWithTimeout(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });
    if (r.status === 404) return UNKNOWN_SYMBOL;
    if (!r.ok) return null;
    const data = await r.json();
    const chart = data?.chart?.result?.[0];
    if (!chart || data.chart.error) return null;
    const divs = chart.events?.dividends || {};
    const entries = Object.values(divs);
    if (!entries.length) return [];
    return entries
      .map((d) => ({
        date: new Date(d.date * 1000).toISOString().slice(0, 10),
        amount: d.amount,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return null;
  }
}

// Fallback for tickers Yahoo returns null/empty on (e.g. ADRs).
// Returns [{date:"YYYY-MM-DD", amount, payDate:"YYYY-MM-DD"|null}] or null on failure.
async function fetchFinnhubDividends(ticker, apiKey) {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 10 * 365 * 86400000).toISOString().slice(0, 10);
  const url =
    `https://finnhub.io/api/v1/stock/dividend` +
    `?symbol=${encodeURIComponent(ticker)}&from=${from}&to=${to}&token=${encodeURIComponent(apiKey)}`;
  try {
    const r = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    const data = await r.json();
    if (!Array.isArray(data) || !data.length) return null;
    return data
      .filter((d) => d.date && d.amount != null)
      .map((d) => ({
        date: d.date,                     // ex-date, already YYYY-MM-DD
        amount: d.amount,
        payDate: d.payDate || null,       // Finnhub includes pay date directly
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return null;
  }
}

const MS_PER_DAY = 86400000;
function daysBetween(isoA, isoB) {
  return Math.abs(
    (new Date(isoA + 'T00:00:00Z').getTime() - new Date(isoB + 'T00:00:00Z').getTime()) / MS_PER_DAY
  );
}

// Fetch pay dates from Polygon. Returns [{exDate, payDate}] (both already YYYY-MM-DD), or
// null on failure (network / 429 / no key). Rows without both dates are dropped. An empty
// array (ticker has no covered dividends) is a valid "warm" result, distinct from null.
async function fetchPolygonPayDates(ticker) {
  const apiKey = process.env.POLYGON_API_KEY;
  if (!apiKey) return null;
  const url =
    `https://api.polygon.io/v3/reference/dividends` +
    `?ticker=${encodeURIComponent(ticker.toUpperCase())}&limit=1000&apiKey=${encodeURIComponent(apiKey)}`;
  try {
    const r = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) return null; // 429 (rate limit) or other → retry on a later request
    const data = await r.json();
    const results = data?.results;
    if (!Array.isArray(results)) return null;
    return results
      .map((row) => ({ exDate: row.ex_dividend_date, payDate: row.pay_date }))
      .filter((x) => x.exDate && x.payDate);
  } catch {
    return null;
  }
}

// Lazily resolve a ticker's pay-date rows from Finnhub, shaped like Polygon's
// [{exDate, payDate}] so they can be matched with the same `payDateForExDate` helper.
// Checks the per-ticker Redis cache first; only hits the Finnhub API on a cold ticker.
// Returns rows[] (possibly empty) on success, or null if Finnhub is unavailable/unkeyed.
async function loadFinnhubPayDateRowsForTicker(redis, ticker, apiKey) {
  if (!apiKey) return null;
  const key = finnhubPayDateCacheKey(ticker);
  const cached = await redis.get(key).catch(() => null);
  if (cached != null) {
    try {
      return JSON.parse(cached);
    } catch {
      /* fall through to refetch */
    }
  }
  const divs = await fetchFinnhubDividends(ticker, apiKey);
  if (divs == null) return null;
  const rows = divs
    .filter((d) => d.date && d.payDate)
    .map((d) => ({ exDate: d.date, payDate: d.payDate }));
  await redis
    .set(key, JSON.stringify(rows), 'EX', FINNHUB_PAYDATE_CACHE_TTL_SECONDS)
    .catch(() => {});
  return rows;
}

// Given a ticker's pay-date rows, return the pay date whose ex-date best matches the
// supplied ex-date (within tolerance), or null if none is close enough.
function payDateForExDate(rows, exDate) {
  if (!Array.isArray(rows)) return null;
  let best = null;
  let bestGap = Infinity;
  for (const row of rows) {
    const gap = daysBetween(row.exDate, exDate);
    if (gap < bestGap) {
      bestGap = gap;
      best = row;
    }
  }
  if (best && bestGap <= EX_DATE_MATCH_TOLERANCE_DAYS) return best.payDate;
  return null;
}

// Read the cached Polygon pay dates of every ticker. Map<ticker, rows[]|null>.
async function readPayDateRows(redis, tickers) {
  const rowsByTicker = new Map();
  await Promise.all(tickers.map(async (ticker) => {
    const cached = await redis.get(payDateCacheKey(ticker)).catch(() => null);
    let rows = null;
    try { rows = cached == null ? null : JSON.parse(cached); } catch { /* refetch */ }
    rowsByTicker.set(ticker, rows);
  }));
  return rowsByTicker;
}

// Fetch Polygon pay dates only for tickers that have a payment without a date,
// at most MAX_FRESH_PAYDATE_FETCHES per request (Polygon's 5/min). Updates
// `rowsByTicker` in place and returns false while lookups are still pending.
async function fetchMissingPayDates(redis, rowsByTicker, tickers) {
  const recheckKey = (ticker) => `${payDateCacheKey(ticker)}:checked`;
  const checked = await Promise.all(tickers.map((t) => redis.get(recheckKey(t)).catch(() => null)));
  const due = tickers.filter((_, i) => checked[i] == null);
  const batch = due.slice(0, MAX_FRESH_PAYDATE_FETCHES);
  const done = await Promise.all(batch.map(async (ticker) => {
    const rows = await fetchPolygonPayDates(ticker);
    if (rows == null) return false;
    rowsByTicker.set(ticker, rows);
    await Promise.all([
      redis.set(payDateCacheKey(ticker), JSON.stringify(rows), 'EX', PAYDATE_CACHE_TTL_SECONDS),
      redis.set(recheckKey(ticker), '1', 'EX', PAYDATE_RECHECK_SECONDS),
    ]).catch(() => {});
    return true;
  }));
  return batch.length === due.length && done.every(Boolean);
}

// Qty of ticker held at close of date, derived from transaction log.
function qtyAtDate(transactions, ticker, date) {
  let qty = 0;
  for (const tx of transactions) {
    if (tx.ticker !== ticker || tx.date > date) continue;
    if (tx.side === 'buy') qty += (tx.qty || 0);
    else if (tx.side === 'sell') qty -= (tx.qty || 0);
  }
  return Math.max(0, qty);
}

// Add known pay dates to the source's payments. When the source has none (delisted
// ticker), the known rows with an amount are the payments.
function withKnownPayments(ticker, divs) {
  const known = KNOWN_PAYMENTS[ticker.toUpperCase()];
  if (!known) return divs;
  if (!divs?.length) {
    const rows = known.filter((k) => k.amount).map((k) => ({ date: k.exDate, amount: k.amount, payDate: k.payDate }));
    return rows.length ? rows : divs;
  }
  return divs.map((d) => (d.payDate ? d : { ...d, payDate: payDateForExDate(known, d.date) }));
}

// Shares that earn a dividend: bought before the ex-date. A purchase on the
// ex-date does not qualify, and a sale on it keeps the right to the payment.
function qtyEntitled(transactions, ticker, exDate) {
  const dayBefore = new Date(Date.parse(exDate + 'T00:00:00Z') - MS_PER_DAY).toISOString().slice(0, 10);
  return qtyAtDate(transactions, ticker, dayBefore);
}

async function mapConcurrent(items, fn, concurrency = 3) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export default async function handler(req, res) {
  res.setHeader?.("Cache-Control", "private, no-store");
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const auth = await authenticate(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  let redis;
  try {
    redis = getRedis();
  } catch {
    return res.status(503).json({ error: 'Storage unavailable.' });
  }

  const body = req.body || {};
  if (!Array.isArray(body.transactions)) {
    return res.status(400).json({ error: 'transactions array required' });
  }

  // "Today" for the future-pay-date guard below MUST be the caller's LOCAL calendar
  // day, not the server's UTC clock — Vercel functions run in UTC, which rolls over
  // hours before local midnight for negative-offset timezones (US Central, Brazil,
  // etc). Without this, a dividend paid "tomorrow" locally can already read as
  // "today" server-side and get included as received hours early. The client sends
  // its own localTodayISO(); fall back to server UTC only for callers that don't
  // (e.g. any future non-browser caller of this endpoint).
  const todayISO = /^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(body.todayISO)
    ? body.todayISO
    : new Date().toISOString().slice(0, 10);
  const monthStart = todayISO.slice(0, 7) + '-01';
  const previousMonthEnd = new Date(Date.parse(monthStart + 'T00:00:00Z') - MS_PER_DAY).toISOString().slice(0, 10);
  const previousMonth = previousMonthEnd.slice(0, 7);
  const pendingPreviousMonth = new Map();
  const previousMonthCoverage = () => ({
    month: previousMonth,
    complete: pendingPreviousMonth.size === 0,
    pending: [...pendingPreviousMonth].sort(([a], [b]) => a.localeCompare(b))
      .map(([ticker, { exDates, historyUnavailable }]) => ({ ticker, exDates: [...exDates].sort(), historyUnavailable })),
  });

  const transactions = body.transactions;
  // What the UI lists: sources that failed, tickers no source knows, and
  // payments without a confirmed date.
  const sourceCoverage = { failed: [], unknown: [], unconfirmed: [], awaiting: [] };

  // Fidelity-imported stock dividend events: exact amounts, no API fetch needed.
  // These come from bondIncome entries with kind="dividend" (same store as bond interest).
  const fidelityDivEvents = Array.isArray(body.bondIncome)
    ? body.bondIncome.filter((e) => e.kind === 'dividend' && e.ticker && e.date && e.amount > 0)
    : [];
  const fidelityTickers = new Set(fidelityDivEvents.map((e) => e.ticker));

  // Fidelity-imported foreign tax withheld (ADR dividends, e.g. TSM/VALE) — kind="tax".
  // Separate line items from the dividend row they accompany (Fidelity posts the gross
  // dividend and the tax debit as two distinct rows on the same day). Returned as their
  // own events (incomeType "tax", totalReceived negative) so the UI can show gross,
  // tax withheld, and net side by side without ever double-subtracting from the
  // dividend event's totalReceived, which stays the gross Fidelity-reported amount.
  const fidelityTaxEvents = Array.isArray(body.bondIncome)
    ? body.bondIncome.filter((e) => e.kind === 'tax' && e.ticker && e.date && e.amount > 0)
    : [];
  // (ticker, YYYY-MM) pairs with a Fidelity credit. Only used by previousMonthCoverage.
  // De-duplication is per payment: a ticker can pay twice in a month (TFLO in
  // December) while the import covers one of them.
  const fidelityCoveredMonths = new Set(
    fidelityDivEvents.map((e) => `${e.ticker}|${e.date.slice(0, 7)}`)
  );

  // Only US tickers in eligible classes
  const relevant = transactions.filter(
    (tx) =>
      tx.ticker && tx.date && tx.qty != null && tx.side &&
      AUTO_CLASSES.has(tx.assetClass) &&
      !isBrazilianTicker(tx.ticker)
  );

  // Include a hash of Fidelity dividend/tax events in the cache key so that importing
  // new dividends or tax rows from Fidelity immediately invalidates any stale cached response.
  const txsHash = portfolioDigest(todayISO, relevant, fidelityDivEvents, fidelityTaxEvents);
  const key = cacheKey(auth, txsHash);

  if (key) {
    const cached = await redis.get(key).catch(() => null);
    if (cached) return res.status(200).json(JSON.parse(cached));
  }

  // Fetch Yahoo/Finnhub for ALL eligible tickers — including ones with a Fidelity
  // import. We de-dupe per payment below rather than skipping a ticker
  // wholesale, so a partial Fidelity import (e.g. only June) never erases that
  // ticker's API dividends for the months it doesn't cover (e.g. May).
  // Individual bonds are filed by CUSIP, which no dividend source lists. Their
  // coupons come from the broker import.
  const tickers = [...new Set(relevant.map((tx) => tx.ticker))].filter((t) => !CUSIP_RX.test(t));

  if (!tickers.length && !fidelityDivEvents.length && !fidelityTaxEvents.length) {
    return res.status(200).json({ events: [], foreignTax: [], meta: { tickers: 0, eventsFound: 0, previousMonthCoverage: previousMonthCoverage(), coverage: sourceCoverage } });
  }

  // Yahoo (primary, keyless) → ex-dates + amounts.
  // Finnhub (fallback, keyed) → used when Yahoo returns null or empty (common for ADRs).
  // Polygon (keyed, per-ticker cached) → pay dates for Yahoo-sourced events.
  // When tickers is empty (all covered by Fidelity), skip external API calls entirely.
  const finnhubKey = process.env.FINNHUB_API_KEY;
  const serverDay = new Date().toISOString().slice(0, 10);
  const [divsByTicker, rowsByTicker] = await Promise.all([
    mapConcurrent(tickers, async (ticker) => {
      const [yahoo, history] = await Promise.all([
        fetchYahooDividends(ticker),
        loadDividendHistory(redis, ticker),
      ]);
      const unknown = yahoo === UNKNOWN_SYMBOL;
      let divs = unknown ? null : yahoo;
      // An empty Yahoo answer is valid: most tickers here simply pay nothing.
      // The fallback only replaces it when it has actual payments to add.
      if (finnhubKey && !divs?.length) divs = (await fetchFinnhubDividends(ticker, finnhubKey)) || divs;
      return { ticker, divs: withKnownPayments(ticker, divs), history, unknown };
    }, 6),
    readPayDateRows(redis, tickers),
  ]);

  // Tickers with an entitled payment whose date neither the source, the cache
  // nor the saved history knows. This also covers a dividend announced after
  // the weekly cache was written.
  const withoutPayDate = () => divsByTicker.filter(({ ticker, divs, history }) =>
    (divs || []).some(({ date, payDate }) => date <= todayISO && !payDate && !history.has(date) &&
      !payDateForExDate(rowsByTicker.get(ticker), date) && qtyEntitled(transactions, ticker, date) > 0)
  ).map(({ ticker }) => ticker);
  const allWarm = await fetchMissingPayDates(redis, rowsByTicker, withoutPayDate());
  // Second opinion for what Polygon does not cover (ADRs such as TSM).
  const finnhubPayRowsByTicker = new Map();
  if (finnhubKey) {
    await mapConcurrent(withoutPayDate(), async (ticker) => {
      finnhubPayRowsByTicker.set(ticker, await loadFinnhubPayDateRowsForTicker(redis, ticker, finnhubKey));
    }, 6);
  }

  let events = [];
  let payDatesMatched = 0;
  let payDatesMissing = 0;
  let payDatesResolvedViaFinnhub = 0;
  let futureSkipped = 0;
  let payDateUncertainSkipped = 0;
  let historyUnavailableTickers = 0;
  let retainedHistoricalPayments = 0;
  const historyWrites = [];

  // Convert Fidelity-imported dividend events directly — exact totalReceived, no API
  // reconstruction of the amount. $/share and qty are still derived for display: qty is
  // read off the transaction log as of the event date (same helper used for API events),
  // and amountPerShare is back-computed from the exact Fidelity total ÷ that qty. This is
  // an approximation (entitlement is technically fixed at the ex-date, which Fidelity's
  // export doesn't give us — we only have the credit date) but qty rarely changes between
  // ex-date and pay date, so it's accurate in the common case and never overrides totalReceived.
  for (const fe of fidelityDivEvents) {
    if (fe.date > todayISO) { futureSkipped++; continue; }
    const assetClass = relevant.find((tx) => tx.ticker === fe.ticker)?.assetClass || 'Stocks';
    const qty = qtyAtDate(transactions, fe.ticker, fe.date);
    events.push({
      date: fe.date,
      exDate: fe.date,
      payDate: fe.date,
      ticker: fe.ticker,
      assetClass,
      incomeType: 'dividend',
      amountPerShare: qty > 0 ? fe.amount / qty : null,
      qtyHeld: qty > 0 ? qty : null,
      totalReceived: Math.round(fe.amount * 100) / 100,
      currency: 'USD',
      source: 'fidelity',
    });
    payDatesMatched++;
  }

  // Convert Fidelity-imported foreign-tax events. Returned as their own array
  // (`foreignTax`, not merged into `events`) so existing consumers of `events` (KPIs,
  // Income History chart, Position Dividends) keep reflecting gross dividend income
  // unchanged — the UI decides per-view whether/how to net tax against dividends.
  const foreignTax = [];
  for (const fe of fidelityTaxEvents) {
    if (fe.date > todayISO) continue;
    const assetClass = relevant.find((tx) => tx.ticker === fe.ticker)?.assetClass || 'Stocks';
    foreignTax.push({
      date: fe.date,
      ticker: fe.ticker,
      assetClass,
      incomeType: 'tax',
      totalReceived: -Math.round(fe.amount * 100) / 100,
      currency: 'USD',
      source: 'fidelity',
    });
  }

  const heldBeforeCutoff = new Set(relevant
    .filter(tx => tx.side === 'buy' && Number(tx.qty) > 0 && tx.date <= previousMonthEnd)
    .map(tx => tx.ticker));
  const flagPreviousMonth = (ticker, exDate = null) => {
    // The broker import already supplies the authoritative ticker/month
    // amount under the same rule used to de-duplicate estimated payments.
    if (fidelityCoveredMonths.has(`${ticker}|${previousMonth}`)) return;
    if (!pendingPreviousMonth.has(ticker)) pendingPreviousMonth.set(ticker, { exDates: new Set(), historyUnavailable: false });
    const pending = pendingPreviousMonth.get(ticker);
    if (exDate) pending.exDates.add(exDate);
    else pending.historyUnavailable = true;
  };

  // Cash that hasn't landed yet isn't received income. Yahoo lists recently-declared
  // dividends whose ex-date has already passed (so qtyAtDate > 0 and we'd build an event)
  // but whose pay date is still in the future — those must not show in history/KPIs.
  for (const { ticker, divs, history, unknown } of divsByTicker) {
    if (unknown && divs === null) {
      sourceCoverage.unknown.push(ticker);
    } else if (divs === null || (!divs.length && history.size > 0)) {
      if (heldBeforeCutoff.has(ticker)) flagPreviousMonth(ticker);
      historyUnavailableTickers++;
      sourceCoverage.failed.push(ticker);
    }
    // Broker credits that can account for a payment without a known date.
    const credits = [...new Set(fidelityDivEvents.filter((e) => e.ticker === ticker).map((e) => e.date))].sort();
    const assetClass = relevant.find((tx) => tx.ticker === ticker)?.assetClass || 'Stocks';
    const payRows = rowsByTicker.get(ticker); // rows[] | null (not warmed yet)
    const observed = new Map();
    const resolved = [];
    const undated = [];
    for (const { date: exDate, amount, payDate: divPayDate } of divs || []) {
      // Entitlement is fixed at the ex-date — that is the qty that earned this dividend.
      const qty = qtyEntitled(transactions, ticker, exDate);
      if (qty <= 0) continue;
      // Finnhub supplies payDate directly (when Finnhub was the primary source, i.e.
      // Yahoo was empty); Yahoo-sourced events fall back to Polygon lookup first.
      let payDate = divPayDate || payDateForExDate(payRows, exDate);
      let resolvedViaFinnhub = false;
      if (!payDate) {
        payDate = payDateForExDate(finnhubPayRowsByTicker.get(ticker), exDate);
        resolvedViaFinnhub = !!payDate;
      }
      const previous = history.get(exDate);
      if (payDate && payDate < serverDay && Number.isFinite(amount) && amount > 0) {
        if (!observed.has(exDate)) observed.set(exDate, []);
        observed.get(exDate).push({ payDate, amount });
      }
      if (!payDate && previous) {
        const matchingAmount = previous.find(row => row.amount === amount);
        payDate = matchingAmount?.payDate || (previous.length === 1 ? previous[0].payDate : null);
        if (payDate) retainedHistoricalPayments++;
      }
      if (!payDate) {
        payDatesMissing++;
        if (exDate > todayISO) { futureSkipped++; continue; }
        if (exDate <= previousMonthEnd) flagPreviousMonth(ticker, exDate);
        undated.push({ ticker, exDate, amountPerShare: amount, qty });
        continue;
      }
      if (resolvedViaFinnhub) payDatesResolvedViaFinnhub++;
      resolved.push({ exDate, payDate, amount, qty });
    }

    const sourceExDates = new Set((divs || []).map(row => row.date));
    const paymentsByDate = Map.groupBy(resolved, row => row.payDate);
    for (const [exDate, payments] of history) {
      if (sourceExDates.has(exDate)) continue;
      const qty = qtyEntitled(transactions, ticker, exDate);
      if (qty <= 0) continue;
      // Providers can disagree by a day. Prefer the current observation and
      // keep one copy if the archive has both versions during an outage.
      for (const { payDate, amount } of payments) {
        if (!paymentsByDate.has(payDate)) paymentsByDate.set(payDate, []);
        const sameDay = paymentsByDate.get(payDate);
        if (sameDay.some(row => row.exDate !== exDate && row.amount === amount &&
            daysBetween(exDate, row.exDate) <= EX_DATE_MATCH_TOLERANCE_DAYS)) continue;
        retainedHistoricalPayments++;
        const payment = { exDate, payDate, amount, qty };
        resolved.push(payment);
        sameDay.push(payment);
      }
    }
    const updates = {};
    for (const [exDate, payments] of observed) {
      const value = JSON.stringify(payments);
      if (value !== JSON.stringify(history.get(exDate))) updates[exDate] = value;
    }
    if (Object.keys(updates).length) {
      historyWrites.push(redis.hset(dividendHistoryKey(ticker), updates).catch(() => {}));
    }

    // Each credit answers for one payment. Take out those of dated payments
    // first, then let what is left explain the payments without a date.
    for (const { payDate } of resolved) {
      const i = credits.findIndex((date) => daysBetween(date, payDate) <= 7);
      if (i >= 0) credits.splice(i, 1);
    }
    for (const payment of undated) {
      const i = credits.findIndex((date) => date >= payment.exDate && daysBetween(date, payment.exDate) <= PAYMENT_GRACE_DAYS);
      if (i >= 0) { credits.splice(i, 1); continue; }
      if (daysBetween(payment.exDate, todayISO) <= PAYMENT_GRACE_DAYS) sourceCoverage.awaiting.push(payment);
      else { payDateUncertainSkipped++; sourceCoverage.unconfirmed.push(payment); }
    }

    for (const { exDate, payDate, amount, qty } of resolved) {
      payDatesMatched++;
      // Broker credits replace the matching estimate in reconcileDividendPayments.
      if (payDate > todayISO) { futureSkipped++; continue; }
      events.push({
        date: payDate,
        exDate,
        payDate,
        ticker,
        assetClass,
        incomeType: 'dividend',
        amountPerShare: amount,
        qtyHeld: qty,
        totalReceived: Math.round(amount * qty * 100) / 100,
        currency: 'USD',
        source: 'api',
      });
    }
  }
  await Promise.all(historyWrites);

  const reconciliation = reconcileDividendPayments(events);
  events = reconciliation.events;
  events.sort((a, b) => a.date.localeCompare(b.date));

  const result = {
    events,
    foreignTax,
    meta: {
      tickers: tickers.length,
      fidelityTickers: fidelityTickers.size,
      eventsFound: events.length,
      crossMonthPaymentsReconciled: reconciliation.matchedCount,
      foreignTaxFound: foreignTax.length,
      payDatesMatched,
      payDatesMissing,
      payDatesResolvedViaFinnhub,
      futureSkipped,
      payDateUncertainSkipped,
      retainedHistoricalPayments,
      historyUnavailableTickers,
      payDatesWarm: allWarm,
      previousMonthCoverage: previousMonthCoverage(),
      coverage: sourceCoverage,
      payDatesSource: process.env.POLYGON_API_KEY ? 'polygon' : 'none',
    },
  };

  // Always persist the result cache, even when some pay dates are still cold — the old
  // behavior (skip caching entirely until allWarm) meant a portfolio with more cold
  // tickers than MAX_FRESH_PAYDATE_FETCHES could pay could NEVER cache, redoing the full
  // Yahoo/Finnhub/Polygon pipeline on every single request. Warm results get the full
  // until-market-close TTL; partial results get a short TTL so the next request still
  // warms a few more cold tickers instead of being stuck stale.
  if (key) {
    const complete = allWarm && historyUnavailableTickers === 0;
    const ttl = complete ? secondsUntilNextMarketClose() : PARTIAL_CACHE_TTL_SECONDS;
    await redis.set(key, JSON.stringify(result), 'EX', ttl).catch(() => {});
  }

  return res.status(200).json(result);
}

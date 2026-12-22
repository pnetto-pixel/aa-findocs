import { extractBondMeta, buildKnownBondsByDescKey } from '../../lib/bond-meta.js';
import { validDate } from '../../lib/planning-schema.js';
import { computeBankBondsMarketValue } from './bankBonds.js';
import { addCalendarDays, buildHarvestLots, washSaleWarnings } from './taxHarvest.js';
import { linkedHarvestSaleIds, isEligibleHarvestSale } from './taxLinkGuards.js';

const symbol = row => String(row?.ticker || '').trim().toUpperCase();
const add = (map, key, value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};

export function maturitySchedule(transactions, today, bindings = {}) {
  const buys = new Map();
  let invalid = 0;
  const scoped = [];
  for (const tx of transactions || []) {
    if (tx?.assetClass !== 'Bank Bonds' || tx.date > today) continue;
    if (!validDate(tx.date) || !symbol(tx) || !['buy', 'sell'].includes(tx.side) ||
        !Number.isFinite(Number(tx.qty)) || Number(tx.qty) <= 0 || (tx.currency && tx.currency !== 'USD')) {
      invalid++;
      continue;
    }
    scoped.push({ ...tx, ticker: symbol(tx) });
    if (tx.side === 'buy') add(buys, symbol(tx), tx);
  }
  const known = buildKnownBondsByDescKey(scoped);
  for (const sale of scoped) {
    if (sale.side !== 'sell' || buys.has(sale.ticker)) continue;
    const key = sale.redemption && extractBondMeta(sale.ticker)?.descKey;
    if (!key || !buys.has(known.get(key) || bindings[key])) invalid++;
  }
  // Use the same redemption resolution and remaining quantities as Holdings.
  // Fidelity normalizes $1,000 of face value to one unit. Synced purchases
  // reconstructed at par from cost only provide an estimate of principal.
  const { byTicker } = computeBankBondsMarketValue(scoped, {}, bindings);
  const rows = Object.entries(byTicker).map(([ticker, { qty }]) => {
    const dates = new Set(), issuers = new Set();
    let estimated = false;
    for (const buy of buys.get(ticker) || []) {
      const meta = extractBondMeta(buy.notes) || extractBondMeta(buy.ticker);
      const date = buy.maturityDate || meta?.maturityDate;
      if (validDate(date)) dates.add(date);
      const issuer = buy.shortName || meta?.shortName;
      if (issuer) issuers.add(issuer);
      if (buy.syncedBond || String(buy.id).startsWith('sfbond-buy:')) estimated = true;
    }
    const maturity = dates.size === 1 ? [...dates][0] : null;
    const issuer = issuers.size === 1 ? [...issuers][0] : 'Check issuer';
    return { ticker, issuer, maturity, principal: Math.round(qty * 100_000), estimated };
  }).sort((a, b) => (a.maturity || 'z').localeCompare(b.maturity || 'z') || a.issuer.localeCompare(b.issuer));
  const horizons = [30, 90, 365].map(days => {
    const through = addCalendarDays(today, days);
    const included = rows.filter(row => row.maturity >= today && row.maturity <= through);
    return { days, through, principal: Array.isArray(transactions)
      ? included.reduce((sum, row) => sum + row.principal, 0) : null };
  });
  return { rows, horizons, invalid };
}

// Review signals only. Include every account in the ticker-based time windows,
// even when a buy and the corresponding sale are recorded in different ones.
export function taxReview(transactions, today) {
  const rows = (transactions || []).filter(tx => tx && tx.assetClass !== 'Bank Bonds' &&
    ['buy', 'sell'].includes(tx.side) && (!validDate(tx.date) || tx.date <= today));
  const byId = new Map(rows.map(row => [row.id, row]));
  const lots = buildHarvestLots(rows, {}, today);
  const accounts = new Map(), purchases = new Map(), issues = new Map();
  const start = addCalendarDays(today, -30);
  const flag = (ticker, message) => add(issues, ticker || 'Missing symbol', message);
  for (const ticker of lots.uncertainTickers) flag(ticker, 'Review lots · ' +
    lots.uncertaintyReasons[ticker].map(reason => reason.replaceAll('-', ' ')).join(', '));
  for (const ticker of lots.incompleteTickers) flag(ticker, 'Check purchase price and fees');
  for (const tx of rows) {
    const id = tx.accountId ?? null;
    if (!accounts.has(id)) accounts.set(id, {
      label: id === null ? 'Unassigned' : tx.accountName || 'Account ' + (accounts.size + 1),
      count: 0, sales: 0, linked: 0, missing: id === null,
    });
    const account = accounts.get(id);
    account.count++;
    const ticker = symbol(tx);
    if (!ticker) flag(ticker, 'Check transaction · ' + (tx.date || 'undated'));
    if (tx.side === 'sell') {
      account.sales++;
      if (tx.harvestLots?.length && !lots.uncertaintyReasons[ticker]) {
        const same = tx.harvestLots.every(lot => (byId.get(lot.buyId)?.accountId ?? null) === id);
        if (!same) flag(ticker, 'Check lot accounts · ' + tx.date);
        else account.linked++;
      }
      continue;
    }
    if (validDate(tx.date)) {
      add(purchases, ticker, tx);
      if (tx.date >= start) flag(ticker, 'Recent buy · ' + tx.date + ' · ' + account.label);
    }
    for (const saleId of linkedHarvestSaleIds(tx)) {
      const sale = byId.get(saleId);
      const valid = isEligibleHarvestSale(tx, sale);
      flag(ticker, (valid ? 'Linked repurchase' : 'Check repurchase link') + ' · ' + tx.date);
    }
  }
  for (const [ticker, warning] of Object.entries(washSaleWarnings(rows, today))) {
    flag(ticker, 'Marked sale · ' + warning.saleDate + ' · window through ' + addCalendarDays(warning.safeDate, -1));
  }
  for (const sale of rows) {
    if (sale.side !== 'sell' || !sale.harvestSale || !validDate(sale.date)) continue;
    const ticker = symbol(sale);
    const from = addCalendarDays(sale.date, -30), through = addCalendarDays(sale.date, 30);
    for (const buy of purchases.get(ticker) || []) {
      if (buy.date < from || buy.date > through) continue;
      flag(ticker, 'Buy on ' + buy.date + ' near marked sale on ' + sale.date);
    }
  }
  return {
    accounts: [...accounts.values()],
    issues: [...issues].map(([ticker, items]) => ({ ticker, items: [...new Set(items)] }))
      .sort((a, b) => a.ticker.localeCompare(b.ticker)),
  };
}

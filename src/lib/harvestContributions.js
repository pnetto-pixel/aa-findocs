import { isEligibleHarvestSale, linkedHarvestSaleIds } from './taxLinkGuards.js';
import { transactionRate } from './historicalFx.js';

// Match explicitly linked repurchases against actual net sale proceeds. Values
// are matched in the transaction currency before converting to the app's USD
// reporting currency; later purchases cannot change an earlier purchase's match.
export function harvestContributionAdjustments(transactions, usdBrlRate) {
  const rows = (transactions || []).filter(tx => tx && typeof tx.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tx.date));
  const sales = new Map();
  const netSaleUSD = new Map();
  for (const tx of rows) {
    if (tx.side !== 'sell' || tx.harvestSale !== true || !tx.id || sales.has(tx.id)) continue;
    const proceeds = Math.max(0, (Number(tx.qty) || 0) * (Number(tx.price) || 0) - (Number(tx.fee) || 0));
    sales.set(tx.id, { tx, remaining: proceeds });
    const rate = transactionRate(tx, usdBrlRate);
    if (rate) netSaleUSD.set(tx, proceeds / rate);
  }
  const deductions = new Map();
  const saleMatches = new Map();
  const buys = rows.map((tx, index) => ({ tx, index, saleIds: linkedHarvestSaleIds(tx) }))
    .filter(({ tx, saleIds }) => tx.side === 'buy' && saleIds.length)
    .sort((a, b) => a.tx.date.localeCompare(b.tx.date) || a.index - b.index);
  for (const { tx, saleIds } of buys) {
    const linkedSales = [...new Set(saleIds)].map(id => sales.get(id))
      .filter(sale => isEligibleHarvestSale(tx, sale?.tx))
      .sort((a, b) => a.tx.date.localeCompare(b.tx.date));
    let remainingCost = Math.max(0, (Number(tx.qty) || 0) * (Number(tx.price) || 0) + (Number(tx.fee) || 0));
    const rate = transactionRate(tx, usdBrlRate);
    let funded = 0;
    for (const sale of linkedSales) {
      if (remainingCost <= 0) break;
      if (sale.remaining <= 0) continue;
      const matched = Math.min(remainingCost, sale.remaining);
      sale.remaining -= matched;
      remainingCost -= matched;
      funded += matched;
      const matches = saleMatches.get(sale.tx) || [];
      const saleRate = transactionRate(sale.tx, usdBrlRate);
      if (saleRate) matches.push({ buy: tx, amount: matched / saleRate });
      saleMatches.set(sale.tx, matches);
    }
    if (funded > 0 && rate) deductions.set(tx, funded / rate);
  }
  return { deductions, saleMatches, netSaleUSD };
}

// Bond sales already reduce contributions inside a bucket. Credit only the
// portion also deducted from a linked buy in that same bucket to avoid counting
// the same rollover twice; keep the established bond rule otherwise.
export function adjustedContributionAmount(tx, amount, adjustments, bucketKey, included) {
  if (tx.side === 'buy') return Math.max(0, amount - (adjustments.deductions.get(tx) || 0));
  if (tx.side !== 'sell' || tx.assetClass !== 'Bank Bonds') return amount;
  // Ordinary bond sales keep the existing gross-plus-fee convention. A
  // marked harvesting sale must use net proceeds, matching the rollover cap.
  const saleAmount = adjustments.netSaleUSD.get(tx) ?? amount;
  const credit = (adjustments.saleMatches.get(tx) || []).reduce((sum, match) =>
    sum + (included(match.buy) && bucketKey(match.buy) === bucketKey(tx) ? match.amount : 0), 0);
  return Math.max(0, saleAmount - credit);
}

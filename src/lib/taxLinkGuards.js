// A transaction is linked in either direction: it may hold a tax link or be
// the target of a link on another transaction.
import { currencyForAssetClass } from './parsing.js';

const ticker = tx => String(tx.ticker || '').trim().toUpperCase();
const currency = tx => tx.currency || currencyForAssetClass(tx.assetClass);

export function linkedHarvestSaleIds(transaction) {
  if (Array.isArray(transaction.harvestRebuySaleIds)) return transaction.harvestRebuySaleIds;
  return transaction.harvestRebuySaleId ? [transaction.harvestRebuySaleId] : [];
}

export function isEligibleHarvestSale(buy, sale) {
  if (buy.side !== 'buy' || sale?.side !== 'sell' || sale.harvestSale !== true) return false;
  const buyTicker = ticker(buy);
  const buyCurrency = currency(buy);
  return Boolean(buyTicker && buyTicker === ticker(sale) && buyCurrency && buyCurrency === currency(sale) &&
    buy.date && sale.date && sale.date <= buy.date);
}

export function hasTaxLinks(transaction, transactions) {
  if (!transaction) return false;
  if (linkedHarvestSaleIds(transaction).length || transaction.harvestLots?.length) return true;
  return hasExternalTaxReferences(transactions, [transaction.id]);
}

export function hasLinkedRebuys(transaction, transactions) {
  return transactions.some(tx => tx.id !== transaction.id && linkedHarvestSaleIds(tx).includes(transaction.id));
}

// Class changes can change both currency and contribution rules (Bank Bonds),
// so block even same-currency changes until the tax links are removed.
export function hasBulkTaxClassConflict(transactions, ids, nextClass) {
  const selected = new Set(ids);
  return transactions.some((tx) => selected.has(tx.id) && tx.assetClass !== nextClass && hasTaxLinks(tx, transactions));
}

export function hasExternalTaxReferences(transactions, ids) {
  const selected = new Set(ids);
  return transactions.some((tx) => !selected.has(tx.id) &&
    (linkedHarvestSaleIds(tx).some(id => selected.has(id)) || (tx.harvestLots || []).some((lot) => selected.has(lot.buyId))));
}

// Validate links against the complete post-import list: users can deselect
// individual CSV rows or import in replace mode, either of which can orphan a
// reference even when the exported file was internally consistent.
export function validateImportedTaxLinks(transactions) {
  const byId = new Map(transactions.map(tx => [tx.id, tx]));
  const allocated = new Map();
  for (const tx of transactions) {
    const saleIds = linkedHarvestSaleIds(tx);
    if (new Set(saleIds).size !== saleIds.length) return 'A repurchase references the same harvesting sale more than once.';
    if (saleIds.some(id => !isEligibleHarvestSale(tx, byId.get(id)))) {
      return 'A linked repurchase is missing its matching harvesting sale or has incompatible ticker, currency or date.';
    }
    if (!tx.harvestLots?.length) continue;
    if (tx.side !== 'sell') return 'Only sales can have lot allocations.';
    let total = 0;
    for (const lot of tx.harvestLots) {
      const buy = byId.get(lot.buyId);
      const qty = Number(lot.qty);
      if (!buy || buy.side !== 'buy' || !ticker(tx) || ticker(tx) !== ticker(buy) || !currency(tx) || currency(tx) !== currency(buy) || !tx.date || !buy.date || buy.date > tx.date || !Number.isFinite(qty) || qty <= 0) return 'A sale references a missing or incompatible purchase lot.';
      total += qty;
      allocated.set(buy.id, (allocated.get(buy.id) || 0) + qty);
      if (allocated.get(buy.id) > Number(buy.qty) + 1e-8) return 'Linked sales exceed the quantity available in a purchase lot.';
    }
    if (total > Number(tx.qty) + 1e-8) return 'Linked lot quantities exceed the sale quantity.';
  }
  return null;
}

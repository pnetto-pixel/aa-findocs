import { currencyForAssetClass } from "./parsing.js";

export function tradeCurrency(row) {
  return row.currency || currencyForAssetClass(row.assetClass) || "USD";
}

// A purchase adds to net purchases, a sale reduces them. Fees remain a
// separate column, consistent with the ledger's Qty × Price value.
export function transactionSummary(rows) {
  const amounts = new Map();
  const quantities = new Map();
  for (const row of rows) {
    const sign = row.side === "sell" ? -1 : 1;
    const qty = sign * Number(row.qty);
    if (!Number.isFinite(qty)) continue;
    const ticker = String(row.ticker || "").trim().toUpperCase();
    const currency = tradeCurrency(row);
    quantities.set(ticker, qty + (quantities.get(ticker) || 0));
    const value = qty * row.price;
    if (row.price != null && Number.isFinite(value)) amounts.set(currency, value + (amounts.get(currency) || 0));
  }
  return {
    amounts: [...amounts].sort(([a], [b]) => b.localeCompare(a)),
    quantities: [...quantities].sort(([a], [b]) => a.localeCompare(b)),
  };
}

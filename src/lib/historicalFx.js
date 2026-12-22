// BRL per USD. Prefer the rate recorded at execution, then the reference for
// the same calendar day. A missing observation must never imply parity.
export function transactionRate(tx, rates) {
  if ((tx?.currency || (tx?.assetClass==="BRA Stocks" ? "BRL" : "USD")) !== "BRL") return 1;
  for (const value of [tx.effectiveFxRate, tx.fxRate, typeof rates === "number" ? rates : rates?.[tx.date]]) {
    if (typeof value !== "number" && typeof value !== "string") continue;
    const rate = Number(value);
    if (Number.isFinite(rate) && rate > 0) return rate;
  }
  return null;
}

export function pendingFxDates(transactions, rates) {
  return [...new Set((transactions || [])
    .filter(tx => tx?.date && !transactionRate(tx, rates))
    .map(tx => tx.date))].sort();
}

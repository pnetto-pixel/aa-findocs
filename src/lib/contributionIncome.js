// The Transactions income ledger stores tax debits as positive amounts.
// Entries predating the kind field are bond interest.
export function previousMonthIncome(entries, planMonth) {
  const [year, month] = planMonth.split("-").map(Number);
  const incomeMonth = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 7);
  let cents = 0;
  for (const entry of entries) {
    if (entry?.date?.slice(0, 7) !== incomeMonth) continue;
    if (entry.kind && !["dividend", "interest", "tax"].includes(entry.kind)) continue;
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    cents += (entry.kind === "tax" ? -1 : 1) * Math.round(amount * 100);
  }
  return cents / 100;
}

export function savedIncome(snapshot) {
  if (!Number.isFinite(snapshot?.dividends) || snapshot.dividendAmountAvailable === false) return null;
  // Older provisional snapshots wrote zero even when no data was available.
  if (snapshot.planComplete === false && snapshot.dividendAmountAvailable == null && snapshot.dividends === 0) return null;
  return snapshot.dividends;
}

export function incomeChanged(previous, current) {
  return Number.isFinite(previous) && Math.round(previous * 100) !== Math.round(current * 100);
}

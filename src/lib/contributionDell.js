import { transactionRate } from "./historicalFx.js";

// The transition month used cash. Preserve its saved manual value, including zero.
export function previousDellSaleMonth(planMonth) {
  if (planMonth < "2026-12") return null;
  const [year, month] = planMonth.split("-").map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

export function grossDellSalesUSD(transactions, saleMonth, usdBrlRate) {
  let total = 0;
  for (const tx of transactions) {
    if (tx?.side !== "sell" || String(tx.ticker ?? "").trim().toUpperCase() !== "DELL") continue;
    if (tx.date?.slice(0, 7) !== saleMonth) continue;
    const qty = Number(tx.qty);
    const price = Number(tx.price);
    if (!(qty > 0 && price > 0) || !Number.isFinite(qty * price)) continue;
    const gross = qty * price;
    const rate = transactionRate(tx, usdBrlRate);
    if (!rate) return null;
    total += gross / rate;
  }
  return total;
}

export function initialDellPlan(month, snapshot) {
  if (snapshot?.dellSaleMode === "manual" &&
      typeof snapshot.dellSale === "number" &&
      Number.isFinite(snapshot.dellSale) && snapshot.dellSale >= 0) {
    return snapshot.dellSale;
  }
  return month === "2026-11" ? 24 * 330 : 0;
}

export function validDellAmount(value) {
  return (typeof value === "string" || typeof value === "number") &&
    String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
}

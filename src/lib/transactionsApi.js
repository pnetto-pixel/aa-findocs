import { apiFetch } from "./apiClient.js";

let generation=0;
export function resetTransactionsRevision() { generation++; }

export async function fetchTransactionsFromServer(auth) {
  const session = generation;
  const res = await apiFetch("/api/transactions");
  if (res.status === 401) {
    const err = new Error("Unauthorized");
    err.code = 401;
    throw err;
  }
  if (res.status === 503) {
    const err = new Error("Storage not configured");
    err.code = 503;
    throw err;
  }
  if (!res.ok) {
    let msg = `Storage ${res.status}`;
    try {
      const j = await res.json();
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  if (generation !== session) throw new Error("Account changed. Reload transactions.");
  if (!("savedAt" in data)) throw Error("Missing transaction revision.");
  return data;
}

export async function saveTransactionsToServer(auth, transactions, bondIncome, splitEvents, pendingPatch, expectedSavedAt) {
  // bondIncome / splitEvents are optional; when omitted the server preserves
  // the existing value (read-modify-write), so non-import saves never wipe them.
  const body = { transactions, expectedSavedAt };
  if (pendingPatch) body.pendingPatch = pendingPatch;
  if (Array.isArray(bondIncome)) body.bondIncome = bondIncome;
  if (Array.isArray(splitEvents)) body.splitEvents = splitEvents;
  const session = generation;
  const res = await apiFetch("/api/transactions", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 409) {
    // Another device saved after we last read — keep the stale marker so
    // further saves also fail; reloading the app is the way to resync.
    const err = new Error(
      "Transactions changed on another device. Reload the app to sync."
    );
    err.code = 409;
    throw err;
  }
  if (!res.ok) {
    let msg = `Save ${res.status}`;
    try {
      const j = await res.json();
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  if (generation !== session) throw new Error("Account changed. Reload transactions.");
  if (!("savedAt" in data)) throw Error("Missing transaction revision.");
  return data;
}

// Apply a split/grouping to a transaction list. Adjusts every transaction for
// the ticker dated strictly BEFORE the split date: qty x (num/den), price x
// (den/num), and records an audit trail (originalQty/originalPrice/splitDate).
// Transactions on or after the split date, or for other tickers, pass through.
export function applySplitToTransactions(transactions, { ticker, date, numerator, denominator }) {
  const num = Number(numerator), den = Number(denominator);
  const tkr = String(ticker).toUpperCase();
  return transactions.map((tx) => {
    if ((tx.ticker || "").toUpperCase() !== tkr || tx.date >= date) return tx;
    const origQty = tx.qty, origPrice = tx.price;
    return {
      ...tx,
      qty: parseFloat((origQty * (num / den)).toFixed(6)),
      price: parseFloat((origPrice * (den / num)).toFixed(6)),
      ...(Array.isArray(tx.harvestLots) && {
        harvestLots: tx.harvestLots.map((lot) => ({ ...lot, qty: parseFloat((Number(lot.qty) * (num / den)).toFixed(6)) })),
      }),
      splitAdjusted: true,
      originalQty: origQty,
      originalPrice: origPrice,
      splitDate: date,
    };
  });
}

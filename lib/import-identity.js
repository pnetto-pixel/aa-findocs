// Shared by the feed, CSV preview and approval. A generated UI id is never a
// provider identity. Keep legacy rows without account metadata readable.
const ticker = row => String(row.ticker || "").trim().toUpperCase();
export const sameAccount = (a, b) =>
  a.accountId == null || b.accountId == null || String(a.accountId) === String(b.accountId);

export function providerKey(row) {
  if (row?.simplefinId == null || String(row.simplefinId) === "") return null;
  return JSON.stringify(["simplefin", String(row.accountId ?? ""), String(row.simplefinId)]);
}

export function tradeDupKey(row) {
  const identity = providerKey(row);
  if (identity) return identity;
  const key = [ticker(row), row.side, Number(row.qty), row.date];
  if (row.price != null) key.push(Number(row.price), Number(row.fee || 0), row.currency || "USD");
  if (row.accountId != null) key.push(row.accountId);
  return key.join("|");
}

export function incomeKey(row) {
  return providerKey(row) || JSON.stringify([
    row.date, ticker(row), Number(row.amount), row.kind || "", row.currency || "USD", row.accountId ?? "",
  ]);
}

// Flag collisions even when economics are merely close. The UI leaves these
// unchecked so the investor can compare both records before including them.
export function possibleMatch(row, existing) {
  return existing.find(other => {
    if (providerKey(row) && providerKey(other)) return false;
    if (!sameAccount(row, other) || ticker(row) !== ticker(other)) return false;
    if ((row.currency || "USD") !== (other.currency || "USD")) return false;
    if (row.amount != null) {
      return row.date === other.date && row.kind === other.kind && Number(row.amount) === Number(other.amount);
    }
    if (row.side !== other.side || Math.abs(Date.parse(row.date) - Date.parse(other.date)) > 3 * 86400000) return false;
    return Number(row.qty) === Number(other.qty) ||
      Math.abs(row.price * row.qty - other.price * other.qty) <= 0.01;
  });
}

export function unrecorded(rows, live, keyOf = tradeDupKey) {
  const seen = new Set(live.map(keyOf));
  return rows.filter(row => {
    const key = keyOf(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

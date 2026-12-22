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

// An approval made before account IDs were stored can still have a stable
// provider ID. Give it an account only when the whole batch agrees on one.
// Never persist the inferred account or reuse one account's ID in another.
export function providerIdentity(rows) {
  const accounts = new Map();
  for (const row of rows) {
    if (!providerKey(row) || row.accountId == null) continue;
    const id = String(row.simplefinId);
    const account = String(row.accountId);
    if (!accounts.has(id)) accounts.set(id, account);
    else if (accounts.get(id) !== account) accounts.set(id, null);
  }
  return row => {
    if (row.accountId != null || !providerKey(row)) return providerKey(row);
    const accountId = accounts.get(String(row.simplefinId));
    return accountId == null ? providerKey(row) : providerKey({...row, accountId});
  };
}

function incomeTerms(row) {
  return JSON.stringify([row.date, ticker(row), row.kind || "interest", row.currency || "USD", Number(row.amount)]);
}

// Prefer IDs. A single exact CSV/manual counterpart can cover a single
// payment. Repeated amounts or ambiguous accounts stay visible for review.
export function reconcileIncome(staged, live, fresh = []) {
  const identity = providerIdentity([...staged, ...live, ...fresh]);
  const key = row => identity(row) || incomeKey(row);
  const saved = new Set(live.map(key));
  const previous = new Set(staged.map(key));
  const queue = new Map();
  for (const row of [...staged, ...fresh]) {
    const id = key(row);
    if (!saved.has(id)) queue.set(id, row);
  }
  const matches = new Map();
  const counts = new Map();
  for (const row of live) {
    const terms = incomeTerms(row);
    matches.set(terms, matches.has(terms) ? null : row);
  }
  for (const row of queue.values()) {
    const terms = incomeTerms(row);
    counts.set(terms, (counts.get(terms) || 0) + 1);
  }
  const rows = [];
  let added = 0;
  for (const [id, row] of queue) {
    const terms = incomeTerms(row);
    const match = matches.get(terms);
    if (match && ticker(row) && counts.get(terms) === 1 && sameAccount(row, match) &&
        (!providerKey(row) || !providerKey(match))) continue;
    rows.push(row);
    if (!previous.has(id)) added++;
  }
  return { rows, added };
}

// Flag collisions even when economics are merely close. The UI leaves these
// unchecked so the investor can compare both records before including them.
export function possibleMatch(row, existing) {
  return existing.find(other => {
    if (!sameAccount(row, other)) return false;
    if (providerKey(row) && providerKey(other)) {
      if (row.accountId != null && other.accountId != null) return false;
      return String(row.simplefinId) === String(other.simplefinId) ||
        (row.amount != null && incomeTerms(row) === incomeTerms(other));
    }
    if (ticker(row) !== ticker(other)) return false;
    if ((row.currency || "USD") !== (other.currency || "USD")) return false;
    if (row.amount != null) {
      return incomeTerms(row) === incomeTerms(other);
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

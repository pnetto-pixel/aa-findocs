import { apiFetch } from "./apiClient.js";
import { marketDayKey } from "./marketDay.js";
function localTodayISO(d = new Date()) {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

const memCache = new Map();
if (typeof window !== "undefined") window.addEventListener("portfolio-session-ended",()=>memCache.clear());
export function divCacheHash({ transactions, bondIncome, day, accountId }) {
  return JSON.stringify([accountId, day, marketDayKey(), transactions, bondIncome]);
}
export function getDivCacheEntry(hash) { return memCache.get(hash) || null; }
export function setDivCacheEntry(hash, data) {
  if (memCache.size>=3) memCache.delete(memCache.keys().next().value);
  memCache.set(hash,data);
}
// Single entry point every call site (Dividends.jsx, Performance.jsx,
// AporteQuinzenal.jsx, App.jsx's warm-up) should use instead of hand-rolling
// a fetch + cache. Usage:
//
//   const { cached, fresh } = fetchDividendsCached({ auth, transactions, bondIncome, todayISO });
//   if (cached) applyImmediately(cached);       // optimistic render, may be stale
//   fresh.then(applySilently).catch((err) => {  // always fires in the background
//     if (err.code === 401) onAuthFail?.();
//   });
//
// `fresh` always issues the POST — even when `cached` is non-null — so a
// server-side change (e.g. a pay date that just resolved) still reaches the
// UI eventually. The caller decides how to reconcile cached vs fresh (every
// current call site just overwrites state silently, since the values rarely
// differ).
export function fetchDividendsCached({ auth, transactions, bondIncome, todayISO }) {
  const day = todayISO || localTodayISO();
  const hash = divCacheHash({ transactions, bondIncome, day, accountId: auth.accountId });
  const cached = getDivCacheEntry(hash);
  const fresh = (async () => {
    const res = await apiFetch("/api/dividends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transactions, bondIncome, todayISO: day }),
    });
    if (res.status === 401) {
      const err = new Error("Unauthorized");
      err.code = 401;
      throw err;
    }
    if (!res.ok) throw new Error(`Dividends: ${res.status}`);
    const data = await res.json();
    setDivCacheEntry(hash, data, day);
    return data;
  })();
  return { cached, fresh };
}

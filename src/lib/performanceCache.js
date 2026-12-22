// A request retains a reference only to its own generation. Late responses
// from before logout, an edit or a market close cannot populate a new cache.
let generation = null;

export function clearPerformanceCache() {
  generation = null;
}

export function performanceCache(auth, revision, marketDay) {
  if (!generation || generation.auth !== auth ||
      generation.revision !== revision || generation.marketDay !== marketDay) {
    const entries = new Map();
    generation = {
      auth, revision, marketDay,
      get: key => entries.get(key),
      set(key, value) {
        if (entries.size >= 12) entries.delete(entries.keys().next().value);
        entries.set(key, value);
      },
    };
  }
  return generation;
}

if (typeof window !== "undefined") window.addEventListener("portfolio-session-ended", clearPerformanceCache);

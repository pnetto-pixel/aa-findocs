import { useEffect, useRef, useState } from "react";
import { apiFetch } from "./apiClient.js";
import { pendingFxDates } from "./historicalFx.js";

const EMPTY = Object.freeze({});

// Only dates leave the browser. Never serve a previous date set while the new
// one is loading, as callers can write the result to a financial snapshot.
export function useHistoricalFx(auth, transactions, enabled = true, onAuthFail) {
  const key = enabled ? pendingFxDates(transactions).join(",") : "";
  const fail = useRef(onAuthFail);
  fail.current = onAuthFail;
  const [state, setState] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key || !auth) return;
    const controller = new AbortController();
    const dates = key.split(",");
    async function load() {
      let rates = EMPTY;
      try {
        const res = await apiFetch("/api/perf-history?resource=fx", {
          method: "POST", signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dates }),
        });
        if (res.status === 401) fail.current?.();
        if (res.ok) rates = (await res.json()).rates || EMPTY;
      } catch { /* Keep unresolved dates pending. */ }
      if (!controller.signal.aborted) setState({ key, auth, attempt, rates });
    }
    load();
    return () => controller.abort();
  }, [key, auth, attempt]);
  const current = key && state?.key === key && state.auth === auth;
  const rates = current ? state.rates : EMPTY;
  const missing = enabled ? pendingFxDates(transactions, rates) : [];
  const loading = !!(key && auth && (!current || state.attempt !== attempt));
  useEffect(() => {
    if (loading || !missing.length) return;
    const refresh = () => retry(n => n + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [loading, missing.length]);
  return { rates, loading, missing, retry: () => retry(n => n + 1) };
}

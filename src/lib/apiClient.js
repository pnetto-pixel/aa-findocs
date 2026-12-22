// The cookie is HttpOnly. Context ties requests to the tab that read this account.
let session = null;
let ledger = null;
let revision = 0;
export function invalidateLedger() {
  ledger = null;
  revision++;
}
export function endSession() {
  session?.controller.abort();
  session = null;
  invalidateLedger();
  if (typeof window !== "undefined") window.dispatchEvent(new Event("portfolio-session-ended"));
}
export function beginSession(auth) {
  if (!auth?.context || !auth?.accountId) throw Error("Invalid session.");
  if (session) endSession();
  session = { ...auth, controller:new AbortController() };
}
export function sessionRequest(method, credentials, signal) {
  return fetch("/api/session", {
    method, signal, cache:"no-store", credentials:"same-origin", redirect:"error",
    headers:{"x-portfolio-client":"1","Content-Type":"application/json"},
    body:credentials ? JSON.stringify(credentials) : undefined,
  });
}

export async function apiFetch(url,options={}) {
  const current = session;
  if (!current || !url.startsWith("/api/")) throw Error("Session ended.");
  const tx = url === "/api/transactions";
  const read = tx && (!options.method || options.method === "GET");
  const share = read && !options.signal;
  if (tx && !read) invalidateLedger();
  const ticket = revision;
  const send = async () => {
    const headers = new Headers(options.headers);
    headers.set("x-portfolio-client","1");
    headers.set("x-portfolio-context",current.context);
    const signal = options.signal ? AbortSignal.any([options.signal,current.controller.signal]) : current.controller.signal;
    const result = await fetch(url,{...options, headers, signal, credentials:"same-origin",redirect:"error",cache:"no-store"});
    if (session!==current || signal.aborted) throw Error("Session changed.");
    if (result.status===401 || result.status===403) {
      endSession();
      if (typeof window!=="undefined") window.dispatchEvent(new Event("portfolio-access-lost"));
    }
    if (tx && !read) invalidateLedger();
    return result;
  };
  if (!share) return send();
  if (!ledger || ledger.expires <= Date.now() || options.cache==="reload") {
    const entry = { expires:Infinity };
    ledger = entry;
    entry.result = send().then(async response => {
      if (!response.ok) {
        if (ledger===entry) ledger=null;
        return response;
      }
      await response.clone().json();
      entry.expires = Date.now()+10000;
      return response;
    }).catch(error => {
      if (ledger===entry) ledger=null;
      throw error;
    });
  }
  const response=await ledger.result;
  if (session!==current || revision!==ticket) throw Error("Records changed. Refresh to continue.");
  return response.clone();
}
if (typeof window!=="undefined") {
  const resume=()=>{ if (!document.hidden && ledger && ledger.expires!==Infinity) invalidateLedger(); };
  window.addEventListener("focus",resume);
  document.addEventListener("visibilitychange",resume);
}

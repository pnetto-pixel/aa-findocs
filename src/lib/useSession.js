import { useCallback, useEffect, useState } from "react";
import { beginSession, endSession, sessionRequest } from "./apiClient.js";
import { resetTransactionsRevision } from "./transactionsApi.js";

const lock = "portfolio-logout-pending";
const tabSignal = "portfolio-session-change";
function local(action) { try { return action(localStorage); } catch { return undefined; } }
function notifyTabs() { local(s=>s.setItem(tabSignal,crypto.randomUUID())); }
function clearLegacy() {
  local(s=>{
    for (const key of Object.keys(s)) {
      if (/^(auth|app_password|usdBrlRate|tickerStatus|alertLog|divCache|aporteRealizado|aporteConfig)(:|$)/.test(key)) s.removeItem(key);
    }
  });
}

// Old unscoped positions never serve as an account or a network fallback.
// Offer a local download only when every non-system identifier matches
// positions already verified in this signed-in account.
export function matchingLegacyCopy(positions) {
  return local(s=>{
    const legacy=JSON.parse(s.getItem("holdings") || "null");
    if (!Array.isArray(legacy)) return null;
    const system = ["cash-permanent","bank-bonds-aggregate"];
    const own = legacy.filter(h=>!system.includes(h.id));
    if (!own.length || !own.every(h=>typeof h.id==="string" && h.id.length>=8 &&
        positions.some(p=>p.id===h.id && p.ticker===h.ticker))) return null;
    return legacy;
  });
}

async function finishLogout() {
  const result = await sessionRequest("DELETE");
  if (!result.ok) throw Error("Sign-out pending.");
  local(s=>s.removeItem(lock));
}

export function useSession() {
  const [auth,setAuth]=useState(null);
  const [phase,setPhase]=useState("checking");
  const [attempt,setAttempt]=useState(0);
  const forget=useCallback(()=>{
    endSession();
    resetTransactionsRevision();
    setAuth(null);
    setPhase("guest");
  },[]);
  useEffect(()=>{
    clearLegacy();
    const controller=new AbortController();
    const synced=e=>{ if (e.key===tabSignal) { controller.abort(); forget(); } };
    const restored=e=>{ if (e.persisted) location.reload(); };
    window.addEventListener("storage",synced);
    window.addEventListener("pageshow",restored);
    window.addEventListener("portfolio-access-lost",forget);
    const init=async()=>{
      if (local(s=>s.getItem(lock))) {
        await finishLogout();
        if (!controller.signal.aborted) forget();
        return;
      }
      const res=await sessionRequest("GET",undefined,controller.signal);
      if (controller.signal.aborted) return;
      if ([401,403].includes(res.status)) return forget();
      if (!res.ok) throw Error("Cannot reach server.");
      const current=await res.json();
      if (controller.signal.aborted) return;
      beginSession(current);
      setAuth(current);
      setPhase("active");
    };
    init().catch(()=>{ if (!controller.signal.aborted) setPhase("offline"); });
    return ()=>{
      controller.abort();
      window.removeEventListener("storage",synced);
      window.removeEventListener("pageshow",restored);
      window.removeEventListener("portfolio-access-lost",forget);
    };
  },[attempt,forget]);
  useEffect(()=>{
    if(!auth) return;
    const expire=()=>{if(Date.now()>=auth.expiresAt) forget();};
    const timer=setTimeout(forget, Math.max(0,auth.expiresAt-Date.now()));
    document.addEventListener("visibilitychange",expire);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",expire);};
  },[auth,forget]);

  const login=useCallback(async credentials=>{
    const res=await sessionRequest("POST",credentials);
    if (!res.ok) throw Error(res.status===429 ? "Too many attempts. Try again later." :
      res.status===403 ? "This account has no access." : res.status===401 ? "Sign-in failed." : "Sign-in service unavailable.");
    local(s=>s.removeItem(lock));
    notifyTabs();
    // Start with a fresh JS context, including callbacks from pending imports.
    location.reload();
  },[]);
  async function logout() {
    local(s=>s.setItem(lock,"1"));
    forget();
    notifyTabs();
    setPhase("checking");
    try { await finishLogout(); setPhase("guest"); }
    catch { setPhase("offline"); }
  }
  return {auth,phase,login,logout,forget,retry:()=>{setPhase("checking");setAttempt(a=>a+1);}};
}

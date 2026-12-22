import { useEffect, useRef, useState } from "react";
import { mergePositions } from "./mergePositions.js";

export function usePositionSave(positions, setPositions, ready, save, load) {
  const base=useRef(null);
  const [generation,update]=useState(0);
  const [failure,setFailure]=useState(null);
  const [busy,setBusy]=useState(false);
  const [review,setReview]=useState(null);
  const inFlight=useRef(false);
  const latest=useRef(positions);
  latest.current=positions;
  const dirty=base.current && base.current.holdings!==positions;
  const reset=(holdings,savedAt)=>{
    base.current={holdings,savedAt};
    setFailure(null);
    setReview(null);
    update(i=>i+1);
  };
  useEffect(()=>{
    if (!dirty || !ready || failure || inFlight.current) return;
    const handle=setTimeout(async()=>{
      inFlight.current=true;
      setBusy(true);
      try {
        const result=await save(positions,base.current.savedAt);
        reset(positions,result.savedAt);
      } catch (e) {
        setFailure(e.code===409 ? "conflict" : "offline");
      } finally {inFlight.current=false;setBusy(false);}
    },700);
    return ()=>clearTimeout(handle);
  },[positions,ready,generation,failure,dirty]);
  useEffect(()=>{
    if (!dirty && !busy) return;
    const warn=e=>{e.preventDefault(); e.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,busy]);
  async function compare() {
    setBusy(true);
    try { setReview(await load()); }
    catch {setFailure("offline");}
    finally {setBusy(false);}
  }
  const diff=review && mergePositions(base.current.holdings,positions,review.holdings);
  function resolve(reapply) {
    if (!review || positions!==latest.current) return;
    reset(review.holdings,review.savedAt);
    setPositions(reapply ? diff.merged : review.holdings);
  }
  return {reset,compare,diff,resolve,busy,state: failure || (!ready ? "loading" : dirty || busy ? "saving" : "synced"),
    savedAt:base.current?.savedAt ?? null};
}

import {useState} from "react";
import { Wallet, ArrowLeftRight, CalendarDays, MoreHorizontal } from "lucide-react";
import InfoHelp from "./InfoHelp.jsx";
import InfoDialog from "./InfoDialog.jsx";
import { BANK_BONDS_ID, computeBankBondsMarketValue } from "./lib/bankBonds.js";
import { tickerKey } from "./lib/holdingsAllocation.js";

export function MobileNav({view,navigate}) {
  const [more,setMore]=useState(false);
  const extra=[["performance","Performance"],["dividends","Dividends"],["events","Events"],["planning","Planning"]];
  const current=extra.find(([id])=>id===view);
  return <>
    <nav className="mobile-nav" aria-label="Portfolio">
      {[["dashboard","Holdings",Wallet],["transactions","Transactions",ArrowLeftRight],["aporte","Contributions",CalendarDays]].map(([id,name,Icon])=>
        <button key={id} aria-current={view===id?"page":undefined} onClick={()=>navigate(id)}><Icon size={18}/>{name}</button>)}
      <button aria-haspopup="dialog" aria-expanded={more} aria-current={current?"page":undefined} onClick={()=>setMore(true)}>
        <MoreHorizontal size={18}/>More</button>
    </nav>
    {more && <InfoDialog title="More" onClose={()=>setMore(false)}>
      <div className="more-list">{extra.map(([id,name])=><button key={id} aria-current={view===id?"page":undefined}
        onClick={()=>{setMore(false); navigate(id);}}>{name}</button>)}</div>
    </InfoDialog>}
  </>;
}

export function SaveWarning({saver}) {
  if (!["conflict","offline"].includes(saver.state)) return null;
  const {diff}=saver;
  return <section className="panel warning" role="alert">
    <strong>{saver.state==="conflict" ? "Holdings changed on another device." : "Save could not be confirmed."}</strong>
    <p>This draft is only in this tab. Review it before leaving.</p>
    {diff ? <>
      <p>Changed on server · {diff.changes.join(", ")||"No differences"}</p>
      {diff.conflicts.length>0 && <p>Reapplying replaces these server edits with yours · {diff.conflicts.join(", ")}</p>}
      <button onClick={()=>saver.resolve(true)}>Reapply my changes</button>
      <button onClick={()=>{if(confirm("Discard this draft?")) saver.resolve(false);}}>Use server copy</button>
    </> : <button onClick={saver.compare} disabled={saver.busy}>Compare with server</button>}
  </section>;
}

export function valuationCoverage(positions,rate) {
  const active=positions.filter(h=>h.manualMode==="value" || h.qty!==0);
  const missing=active.filter(h=>{
    if (h.type!=="manual") return !(h.price>0) || !!h.error;
    if (h.manualMode==="value") return !Number.isFinite(h.manualValue) || (h.manualValue!==0 && h.manualCurrency==="BRL" && !(rate>0));
    return !Number.isFinite(h.qty) || !(h.manualPrice>0);
  });
  const quoted=active.filter(h=>h.type!=="manual");
  const stamps=quoted.map(h=>Date.parse(h.lastUpdated)).filter(Number.isFinite);
  return {complete:missing.length===0,missing:missing.map(h=>h.ticker),covered:active.length-missing.length,
    count:active.length,quoted:quoted.length,oldest:stamps.length===quoted.length && stamps.length ? Math.min(...stamps):null};
}

export function ValuationStatus({coverage:c,allComplete,snapshotError,transactions,holdings,timeAgo}) {
  const bonds=holdings.find(h=>h.id===BANK_BONDS_ID);
  const sources=bonds ? Object.values(computeBankBondsMarketValue(transactions,bonds.bondMarketValues||{}).byTicker) : [];
  const market=sources.filter(r=>r.marketValueSource==="simplefin").length;
  return <div className="helper" role="status">
    {c.covered} of {c.count} valued {c.quoted>0 && <> · Oldest price refresh {c.oldest ? timeAgo(c.oldest) : "unknown"}</>}
    <InfoHelp title="Valuation coverage">Values include manual balances and quotes in the selected scope. The timestamp is the oldest recorded update among quoted positions. Zero quantities require no quote. Monthly snapshots always include DELL. A missing price or FX rate pauses the snapshot.</InfoHelp>
    {sources.length>0 && <div>Bank bonds · {market} at market · {sources.length-market} at cost</div>}
    {!c.complete && <div className="warn">Check price or FX · {c.missing.join(", ")}</div>}
    {(!allComplete || snapshotError) && <div className="warn">{!allComplete?"Incomplete portfolio":"History not confirmed"} · Monthly snapshot paused</div>}
  </div>;
}

export function PurchasePreview({result,budget,invested,rate,hidden}) {
  const fmt=(n,currency="USD")=>hidden?"••••":n.toLocaleString("en-US",{style:"currency",currency});
  const points=n=>(n>0?"+":"")+(100*n).toFixed(2)+" pp";
  return <section className="preview" aria-label="Purchase simulation">
    <div className="metrics">{[["Budget",budget],["Planned buys",result.spent],[result.spent > budget ? "Above period budget" : "Unused", Math.abs(budget-result.spent)]].map(([name,n])=>
      <div key={name}>{name}<strong>{fmt(n/100)}</strong></div>)}</div>
    {result.orders.length>0 && <>
      <div className="helper">Gap from target · before → after <InfoHelp title="Simulated allocation">
        Both columns use invested assets excluding Cash and DELL. A positive gap is above target. Ranking still uses the original Ex-DELL allocation. BRL uses the latest rate. No orders are placed.
      </InfoHelp></div>
      {result.orders.map(order=>{
        const h=order.holding,ticker=tickerKey(h.ticker);
        const value=invested.rows.filter(row=>ticker ? row.ticker===ticker : row.holding===h).reduce((sum,row)=>sum+row.value,0);
        const brl=h.manualCurrency==="BRL"||h.originalCurrency==="BRL"||h.assetClass==="BRA Stocks";
        return <div className="amount-line" key={h.id}>
          <span>{ticker||h.name}{brl && <small> · {rate ? fmt(order.deltaDollars*rate,"BRL") : "FX pending"}</small>}</span>
          {hidden?"••••":<span>{invested.total>0?points(value/invested.total-order.targetWeight):"—"} → {points(order.projectedWeight-order.targetWeight)}</span>}
        </div>;
      })}
    </>}
  </section>;
}

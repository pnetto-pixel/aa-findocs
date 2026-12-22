import {useState} from "react";
import { Wallet, ArrowLeftRight, CalendarDays, MoreVertical, LineChart, Coins } from "lucide-react";
import InfoDialog from "./InfoDialog.jsx";

const tabs = [
  ["dashboard", "Holdings", Wallet],
  ["dividends", "Dividends", Coins, "Div."],
  ["performance", "Performance", LineChart, "Perf."],
  ["transactions", "Transactions", ArrowLeftRight, "Trades"],
  ["aporte", "Contributions", CalendarDays, "Contrib."],
];
const extra = [["events", "Events"], ["planning", "Planning"]];

export function MobileNav({view,navigate}) {
  const [more,setMore]=useState(false);
  return <>
    <nav className="mobile-nav" aria-label="Portfolio">
      {tabs.map(([id,name,Icon,short])=>
        <button key={id} data-tab={id} aria-label={name} aria-current={view===id?"page":undefined} onClick={()=>navigate(id)}>
          <Icon size={19} aria-hidden="true"/>
          <span className="tab-caption">
            <span className={short ? "tab-full" : undefined}>{name}</span>
            {short && <span className="tab-short">{short}</span>}
          </span>
        </button>)}
      <button className="mobile-more" aria-label="More" aria-haspopup="dialog" aria-expanded={more}
      aria-current={extra.some(([id])=>id===view)?"page":undefined} onClick={()=>setMore(true)}>
        <MoreVertical size={22} aria-hidden="true"/>
      </button>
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
  return {complete:missing.length===0, missing:missing.map(h=>h.ticker)};
}

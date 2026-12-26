import {useEffect,useRef,useState} from "react";
import { Wallet, ArrowLeftRight, CalendarDays, MoreVertical, LineChart, Coins, CalendarCheck, Target, X } from "lucide-react";
import { useDialog } from "./useDialog.js";

const tabs = [
  ["dashboard", "Holdings", Wallet],
  ["dividends", "Dividends", Coins, "Div."],
  ["performance", "Performance", LineChart, "Perf."],
  ["transactions", "Transactions", ArrowLeftRight, "Trades"],
  ["aporte", "Contributions", CalendarDays, "Contrib."],
];
const extra = [["events", "Events", CalendarCheck], ["planning", "Planning", Target]];

// Title and blurred strip that appear behind the floating tools once the
// page title has scrolled away. Phone layout only (see portfolio.css).
export function TopBar({title}) {
  const [scrolled,setScrolled]=useState(false);
  useEffect(()=>{
    const update=()=>setScrolled(window.scrollY>80);
    update();
    window.addEventListener("scroll",update,{passive:true});
    return ()=>window.removeEventListener("scroll",update);
  },[title]);
  return <div className="top-bar" data-scrolled={scrolled||undefined} aria-hidden="true"><span>{title}</span></div>;
}

function MorePopover({view,choose,onClose}) {
  const {dialogProps}=useDialog({title:"More",onClose});
  return <div className="more-overlay" onClick={event=>{if(event.target===event.currentTarget) onClose();}}>
    <div {...dialogProps} className="more-popover">
      <span className="glass" aria-hidden="true"/>
      {extra.map(([id,name,Icon])=><button key={id} aria-current={view===id?"page":undefined} onClick={()=>choose(id)}>
        <Icon size={20} aria-hidden="true"/>{name}
      </button>)}
    </div>
  </div>;
}

export function MobileNav({view,navigate}) {
  const [more,setMore]=useState(false);
  const pill=useRef(null);
  const drag=useRef(null);
  const [dragAt,setDragAt]=useState(null);
  const active=tabs.findIndex(([id])=>id===view);
  const position=event=>{
    const box=pill.current.getBoundingClientRect();
    return Math.max(0,Math.min(tabs.length-1,(event.clientX-box.left)/box.width*tabs.length-0.5));
  };
  // Sliding a finger along the bar moves the highlight and opens the tab under it.
  const start=event=>{drag.current={x:event.clientX,moved:false};};
  const move=event=>{
    if(!drag.current || (!drag.current.moved && Math.abs(event.clientX-drag.current.x)<10)) return;
    if(!drag.current.moved) {drag.current.moved=true; pill.current.setPointerCapture(event.pointerId);}
    setDragAt(position(event));
  };
  const end=event=>{
    const moved=drag.current?.moved;
    drag.current=null;
    setDragAt(null);
    if(moved && event.type==="pointerup") navigate(tabs[Math.round(position(event))][0]);
  };
  return <>
    <nav className="mobile-nav" aria-label="Portfolio">
      <div className="nav-tabs" ref={pill} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <span className="glass" aria-hidden="true"/>
        <span className="nav-lens" aria-hidden="true" data-dragging={dragAt!==null||undefined}
          style={{transform:`translateX(${(dragAt??Math.max(active,0))*100}%)`,opacity:active<0&&dragAt===null?0:1}}/>
        {tabs.map(([id,name,Icon,short])=>
          <button key={id} data-tab={id} aria-label={name} aria-current={view===id?"page":undefined} onClick={()=>navigate(id)}>
            <Icon size={21} aria-hidden="true"/>
            <span className="tab-caption">
              <span className={short ? "tab-full" : undefined}>{name}</span>
              {short && <span className="tab-short">{short}</span>}
            </span>
          </button>)}
      </div>
      <button className="mobile-more" aria-label="More" aria-haspopup="dialog" aria-expanded={more}
        aria-current={extra.some(([id])=>id===view)?"page":undefined} onClick={()=>setMore(true)}>
        <span className="glass" aria-hidden="true"/>
        {more ? <X size={22} aria-hidden="true"/> : <MoreVertical size={22} aria-hidden="true"/>}
      </button>
    </nav>
    {more && <MorePopover view={view} onClose={()=>setMore(false)} choose={id=>{setMore(false); navigate(id);}}/>}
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

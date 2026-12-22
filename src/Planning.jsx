import {useEffect, useMemo, useState} from "react";
import {EMPTY_MONTH,isPlan,validDate,validMonth} from "../lib/planning-schema.js";
import {usePlanning} from "./lib/usePlanning.js";
import {useHistoricalFx} from "./lib/useHistoricalFx.js";
import {useContributionDate} from "./lib/useRebalanceData.js";
import {annualIncome,monthlyClose,parseDollars,shiftMonth} from "./lib/planning.js";
import {maturitySchedule,taxReview} from "./lib/planningReview.js";
import InfoHelp from "./InfoHelp.jsx";

const fields=[
  ["openingCents","Opening balance"],["closingCents","Observed closing balance"],
  ["priceChangeCents","Price change (+/−)",true],["fxChangeCents","Currency change (+/−)",true],
  ["otherFeesCents","Other fees paid"],
];
const asText=cents=>cents==null?"":(cents/100).toFixed(2);
const asUSD=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const emptyFlow={kind:"deposit",date:"",amount:"",note:""};
const moves={deposit:"Deposit",withdrawal:"Withdrawal",transfer:"Internal transfer"};
const totals=(label,value)=><div className="amount-line" key={label}><span>{label}</span><span>{value}</span></div>;

export default function Planning(props) {
  const state=usePlanning(props.auth,props.onAuthFail);
  const today=useContributionDate();
  const [month,choose]=useState(today.slice(0,7));
  const fx=useHistoricalFx(props.auth,props.transactions,true,props.onAuthFail);
  if (!state.record) return <div className="panel" role="status">{state.status==="loading"?"Loading plan…":
    <>Planning unavailable. <button onClick={state.reload}>Retry</button></>}</div>;
  return <Editor {...props} state={state} today={today} month={month} choose={choose} rates={fx.rates}
    key={month+state.record.revision}/>;
}

function Editor({state,today,month,choose,transactions,bondIncome,holdings,usdBrlRate,totalValue,
  valuesHidden:hidden,onReviewTransactions,onDirtyChange,rates}) {
  const {record:{plan},status,pending,history}=state;
  const current=today.slice(0,7);
  const original=plan.months[month]||EMPTY_MONTH;
  const [values,set]=useState(()=>Object.fromEntries(fields.map(([key])=>[key,asText(original[key])])));
  const [goal,setGoal]=useState(asText(plan.annualGoalCents));
  const [flows,setFlows]=useState(original.flows);
  const [flow,edit]=useState({...emptyFlow,date:current===month?today:month+"-01"});
  const [dirty,mark]=useState(false);
  const [message,tell]=useState("");
  const [check,setCheck]=useState(false);
  const [showIssues,show]=useState(false);
  const busy=status==="saving";
  const fmt=n=>n==null?"—":hidden?"••••":asUSD.format(n/100);
  const inputType=hidden?"password":"text";
  useEffect(()=>{
    onDirtyChange(dirty);
    const before=e=>{ if(dirty){e.preventDefault(); e.returnValue="";} };
    window.addEventListener("beforeunload",before);
    return ()=>{window.removeEventListener("beforeunload",before);onDirtyChange(false);};
  },[dirty,onDirtyChange]);
  const entry={...original,flows,review:dirty?null:original.review};
  let valid=true;
  for (const [key,,signed] of fields) {
    entry[key]=parseDollars(values[key],signed);
    if(values[key].trim() && entry[key]===null) valid=false;
  }
  const annualGoalCents=parseDollars(goal);
  if(goal.trim() && !(annualGoalCents>0)) valid=false;
  const close=monthlyClose({entry,month,today,transactions,bondIncome,holdings,usdBrlRate,rates,pending});
  const annual=annualIncome({...plan,annualGoalCents},bondIncome,today);
  const maturities=useMemo(()=>maturitySchedule(transactions,today,pending?.bondBindings),[transactions,today,pending]);
  const taxes=useMemo(()=>taxReview(transactions,today),[transactions,today]);
  const previous=history?.[shiftMonth(month,-1)]?.value;
  const ending=month===current?totalValue:history?.[month]?.value;
  const changed=()=>{mark(true);tell("");setCheck(false);};
  function addFlow() {
    const amountCents=parseDollars(flow.amount);
    if(!validDate(flow.date)||!flow.date.startsWith(month)||flow.date>today||!(amountCents>0))
      return tell("Use a date in this month up to today and a positive USD amount.");
    setFlows([...flows,{kind:flow.kind,date:flow.date,amountCents,note:flow.note.trim()}]);
    edit({...emptyFlow,date:flow.date});
    changed();
  }
  function save() {
    if(flow.amount || flow.note) return tell("Add or clear the pending cash movement before saving.");
    if(!valid) return tell("Use USD with at most two decimal places. Specify a positive goal or leave it blank.");
    const monthChanged=fields.some(([k])=>original[k]!==entry[k]) || flows!==original.flows;
    entry.review=close.canReview && check ? close.evidence : monthChanged ? null : original.review;
    const next={annualGoalCents,months:monthChanged || check ? {...plan.months,[month]:entry} : plan.months};
    if(!isPlan(next)) return tell("Check statement fields, flows and amounts.");
    state.save(next);
  }
  const ask=()=>!dirty || window.confirm("Discard unsaved plan edits?");
  return <>
    <section className="panel">
      <h2>Monthly close <InfoHelp title="Reconcile the month">
        Use the same accounts throughout. Enter statement price and FX changes separately in USD. Trade fees and net income come from Transactions. Enter other costs once. Internal transfers, buys and sales do not add external capital. A saved review is available only for a past month without differences or unresolved items.
      </InfoHelp></h2>
      <label>Statement month<input type="month" value={month} max={current} disabled={busy} onChange={e=>{
        const m=e.target.value;
        if (validMonth(m) && m<=current && m!==month && ask()) choose(m);
      }}/></label>
      <div className="metrics">
        <div>Calculated close<strong>{fmt(close.calculated)}</strong></div>
        <div>Observed close<strong>{fmt(entry.closingCents)}</strong></div>
        <div>Unexplained<strong className={close.gap ? "warn":""}>{fmt(close.gap)}</strong></div>
      </div>
      <span className={close.verified?"":"warn"}>{close.verified?"Reviewed": "Provisional"}</span>{" "}
      <button aria-expanded={showIssues} onClick={()=>show(!showIssues)}>Review difference ({close.issues.length})</button>
      {showIssues && <div className="helper">
        {close.issues.length===0 ? <p>{month===current?"Wait for month-end to confirm the figures.":"Figures reconcile. Verify all accounts before confirming."}</p>
          : <ul>{close.issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>}
        <button onClick={onReviewTransactions}>Review Transactions</button>
      </div>}
      <fieldset disabled={busy} style={{padding:0,border:0,minWidth:0,margin:0}}>
        <h3>Statement · USD</h3>
        <div className="fields">{fields.map(([k,label,signed])=><label key={k}>{label}
          <input type={inputType} inputMode={signed?"text":"decimal"} autoComplete="off" value={values[k]}
            onChange={e=>{set({...values,[k]:e.target.value});changed();}}/></label>)}</div>
        <div className="helper">Enter zero for confirmed zero amounts. Leave unknowns blank.</div>
        {previous!=null && <button onClick={()=>{set({...values,openingCents:previous.toFixed(2)});changed();}}>Use last snapshot · {fmt(Math.round(previous*100))}</button>}
        {ending!=null && <button onClick={()=>{set({...values,closingCents:ending.toFixed(2)});changed();}}>Use {month===current?"Holdings":"month snapshot"} · {fmt(Math.round(ending*100))}</button>}
        <h3>Cash movements</h3>
        {totals("Net external capital",fmt(close.external))}
        {totals("Internal transfers · excluded",fmt(close.internal))}
        {totals("Recorded net income",fmt(close.net))}
        {totals("Trade fees",fmt(close.fees))}
        {flows.map((row,i)=><div className="amount-line" key={i}>
          <span>{row.date} · {moves[row.kind]} · {fmt(row.amountCents)} {!hidden && row.note}</span>
          <button onClick={()=>{setFlows(flows.filter((_,j)=>j!==i));changed();}}>Remove</button>
        </div>)}
        <div className="fields">
          <label>Movement<select value={flow.kind} onChange={e=>edit({...flow,kind:e.target.value})}>
            {Object.entries(moves).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <label>Date<input type="date" value={flow.date} min={month+"-01"} max={today} onChange={e=>edit({...flow,date:e.target.value})}/></label>
          <label>Amount in USD<input inputMode="decimal" type={inputType} value={flow.amount} onChange={e=>{edit({...flow,amount:e.target.value});changed();}}/></label>
          <label>Note<input type={inputType} maxLength={100} value={flow.note} onChange={e=>{edit({...flow,note:e.target.value});changed();}}/></label>
        </div>
        <button onClick={addFlow}>Add movement</button>
        {close.canReview && <label><input type="checkbox" checked={check||!!close.verified} disabled={close.verified}
          onChange={e=>{mark(true);setCheck(e.target.checked);}}/>I verified all statements and income for this month.</label>}
      </fieldset>
    </section>
    <section className="panel">
      <h2>Income goal <InfoHelp title="Recorded income">The last 12 completed months of recorded USD dividends and interest, less withholding. Excludes projections, sales and principal. Check that imports cover every account. A reviewed month includes months confirmed at zero.</InfoHelp></h2>
      <label>Annual net income target · USD<input type={inputType} inputMode="decimal" disabled={busy} value={goal} onChange={e=>{setGoal(e.target.value);changed();}}/></label>
      <div className="metrics">
        <div>Net income<strong>{fmt(annual.net)}</strong></div>
        <div>Goal covered<strong>{annual.coverage==null?"—":hidden?"••••":(annual.coverage*100).toFixed(1)+"%"}</strong></div>
      </div>
      {!annualGoalCents && <p className="helper">Add a target to see coverage.</p>}
      <p className="helper">{annual.months[0].month} to {annual.months.at(-1).month} · {annual.verified}/12 months reviewed · {annual.recorded} with income records</p>
      {annual.verified<12 && <p className="warn">Partial history. Coverage may be incomplete.</p>}
      <details><summary>Monthly breakdown</summary>
        {annual.months.map(r=>totals(r.month+(r.verified?" · reviewed":" · unverified"),fmt(r.net)))}
      </details>
      <button className="primary" disabled={busy||!dirty||status==="conflict"} onClick={save}>{busy?"Saving…":"Save plan"}</button>
      {dirty && <button disabled={busy} onClick={()=>{if(ask())state.reload();}}>Discard and reload</button>}
      <p role="status">{message||({conflict:"Another device changed the plan. Your draft is still here. Compare it before reloading.",saveError:"Plan save could not be confirmed.",tooLarge:"Plan exceeds the size limit."}[status] || (dirty?"Unsaved changes":status==="saved"?"Plan saved.":""))}</p>
    </section>
    <section className="panel">
      <h2>Bond maturities <InfoHelp title="Principal due">Cumulative calendar windows from today. Bank Bonds use $1,000 face value per normalized unit. Interest stays in income. Check estimates, unknown dates and unsettled redemptions against statements.</InfoHelp></h2>
      <div className="metrics">{maturities.horizons.map(r=><div key={r.days}>Next {r.days} days<strong>{fmt(r.principal)}</strong></div>)}</div>
      {!!maturities.invalid && <p className="warn">Check unmatched or invalid bond records ({maturities.invalid}).</p>}
      {!maturities.rows.length && <div className="helper">No open bonds recorded.</div>}
      {maturities.rows.sort((a,b)=>(a.maturity||"z").localeCompare(b.maturity||"z")).map(r=>totals(
        r.issuer+" · "+r.ticker+" · "+(r.maturity||"Date missing")+(r.maturity && r.maturity<today?" · past due":""),
        (r.estimated?"≈ ":"")+fmt(r.principal)))}
    </section>
    <section className="panel">
      <h2>Tax review <InfoHelp title="Scope of tax checks">Estimated flags for the same ticker. Substantially identical securities and trades in missing accounts may be missed. Review purchases, lot links and repurchases against your records.</InfoHelp></h2>
      <p className="helper">Sales linked to lots by account · Estimates only</p>
      {taxes.accounts.map((r,i)=>totals(hidden?"Account "+(i+1):r.label,r.linked+" / "+r.sales+(r.missing?" · verify account":"")))}
      {taxes.issues.length===0 && <div className="helper">No flagged tickers in the available records.</div>}
      {taxes.issues.map(r=><details key={r.ticker}><summary>{r.ticker} · {r.items.length}</summary>
        {hidden?"Show values to review details.":r.items.map(item=><p key={item}>{item}</p>)}</details>)}
      <button onClick={onReviewTransactions}>Review Transactions</button>
    </section>
  </>;
}

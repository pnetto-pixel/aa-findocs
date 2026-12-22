import {useRef,useState} from "react";
import {apiFetch} from "./lib/apiClient.js";
import {openBackup,sealBackup} from "./lib/backupFile.js";
import {transactionSummary} from "./lib/transactionSummary.js";
import InfoHelp from "./InfoHelp.jsx";

const endpoint="/api/holdings?resource=backup";
async function call(method="GET",body) {
  const result=await apiFetch(endpoint,{method,headers:{"Content-Type":"application/json"},body:body&&JSON.stringify(body)});
  if (!result.ok) throw Error(result.status===409 ? "Records changed. Preview again." :
    result.status===400 ? "Incomplete, invalid or different account." : result.status===413 ? "Account exceeds 3.9 MB." :
    "Could not confirm operation. Check storage before retrying.");
  return result.json();
}
async function download(backup,password,name) {
  const encrypted=await sealBackup(backup,password);
  const url=URL.createObjectURL(new Blob([encrypted],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="portfolio-"+name+"-"+backup.exportedAt.slice(0,10)+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function counts(records) {
  const book=records.transactions,queue=records["fidelity-pending"];
  const totals = new Map(transactionSummary(book?.transactions || []).amounts);
  const net = currency => (totals.get(currency) || 0).toLocaleString("en-US", {minimumFractionDigits:2,maximumFractionDigits:2});
  return {Holdings:records.holdings?.holdings?.length||0,Trades:book?.transactions?.length||0,
    "Net buys · USD excl. fees":net("USD"),"Net buys · BRL excl. fees":net("BRL"),
    Income:book?.bondIncome?.length||0,Splits:book?.splitEvents?.length||0,
    "Plan months":Object.keys(records.planning?.plan.months||{}).length,
    "Net worth months":Object.keys(records["networth-history"]||{}).length,
    "Contribution months":Object.keys(records["contributions-history"]||{}).length,
    "Read alerts":records["alerts-read"]?.readIds.length||0,
    "Pending trades":queue?.transactions.length||0,
    "Pending income":queue?.bondIncome?.length||0,"Unmatched entries":queue?.unmapped?.length||0,
    "Bond matches":Object.keys(queue?.bondBindings||{}).length,
    Preferences:records["holdings-preferences:v1"]?1:0};
}

export default function Backup({auth,valuesHidden,disabled}) {
  const [pass,setPass]=useState("");
  const [confirmPass,repeat]=useState("");
  const [preview,setPreview]=useState(null);
  const [undo,setUndo]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,say]=useState("");
  const file=useRef(null);
  function reset() {setPreview(null);setUndo(false);say("");}
  async function run(action) {
    if (busy || disabled || valuesHidden) return;
    setBusy(true);say("");
    try{
      if (pass.length<12) throw Error("Use a passphrase of at least 12 characters.");
      if (action==="export") {
        if (pass!==confirmPass) throw Error("Confirm the same passphrase for export.");
        await download((await call()).backup,pass,"full");
        say("Encrypted download requested. Keep your passphrase separately.");
        setPass("");repeat("");
      } else if (action==="preview") {
        reset();
        const source=file.current.files[0];
        if (!source || source.size>5400000) throw Error("Select an encrypted portfolio backup up to 5.4 MB.");
        let backup;
        try {backup=await openBackup(await source.text(),pass);}
        catch {throw Error("Check the passphrase and file. No changes made.");}
        if (backup.accountId!==auth.accountId) throw Error("This backup belongs to a different account.");
        await call("POST",{action:"validate",backup});
        const before=await call();
        setPreview({before,backup});
      } else if (action==="undo") {
        await download(preview.before.backup,pass,"before-restore");
        setUndo(true);
        say("Verify that the encrypted recovery file was saved before continuing.");
      } else if (undo && window.confirm("Replace this account with the previewed records? Restore the recovery file to undo.")) {
        await call("PUT",{expectedRevision:preview.before.revision,backup:preview.backup});
        try {localStorage.setItem("portfolio-session-change",crypto.randomUUID());} catch {}
        location.reload();
      }
    } catch(e) {say(e.message); if(action==="apply")resetPreview();}
    finally {setBusy(false);}
  }
  function resetPreview() {setPreview(null);setUndo(false);}
  const before=preview&&counts(preview.before.backup.records);
  const after=preview&&counts(preview.backup.records);
  return <details className="panel" style={{marginTop:18}} onToggle={e=>{
    if (!e.currentTarget.open && !busy) {reset();setPass("");repeat("");}
  }}>
    <summary>Encrypted portfolio backup</summary>
    <p>Restore only to this account. <InfoHelp title="Backup contents">
      Includes saved positions, transactions and tax links, income, splits, preferences, read alerts, monthly history, planning and the feed owner's reconciliation records.
      Excludes logins, provider connections, raw payloads, device settings, caches and unsaved drafts. The passphrase stays on this device and cannot be recovered.
    </InfoHelp></p>
    {valuesHidden ? <p>Show values to manage backups.</p> : <fieldset disabled={busy||disabled} style={{margin:0,padding:0,border:0,minWidth:0}}>
      {disabled && <p>Wait for a confirmed save.</p>}
      <label>Backup passphrase<input type="password" autoComplete="new-password" value={pass} onChange={e=>{setPass(e.target.value);reset();}}/></label>
      <label>Confirm for export<input type="password" autoComplete="new-password" value={confirmPass} onChange={e=>repeat(e.target.value)}/></label>
      <button onClick={()=>run("export")}>Download encrypted backup</button>
      <h3>Restore</h3>
      <label>Encrypted file<input type="file" accept=".json" ref={file} onChange={reset}/></label>
      <button onClick={()=>run("preview")}>Preview restore</button>
      {preview && <>
        <p>Current → backup · {new Date(preview.backup.exportedAt).toLocaleString()}</p>
        {Object.keys(before).map(key=><div className="amount-line" key={key}><span>{key}</span><span>{before[key]} → {after[key]}</span></div>)}
        <p>Sections with changes · {Object.keys(preview.backup.records).filter(k=>
          JSON.stringify(preview.backup.records[k])!==JSON.stringify(preview.before.backup.records[k])).join(", ")||"None"}</p>
        <button onClick={()=>run("undo")}>Download recovery copy</button>
        <button className="primary" disabled={!undo} onClick={()=>run("apply")}>Replace account records</button>
      </>}
    </fieldset>}
    <div role="status">{busy?"Working…":message}</div>
  </details>;
}

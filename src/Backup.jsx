import {Archive, ChevronDown, Download, Upload} from "lucide-react";
import {validHoldings} from "../lib/records.js";
import {useRef,useState} from "react";
import {apiFetch} from "./lib/apiClient.js";
import {openBackup} from "./lib/backupFile.js";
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
function download(backup,name) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:"application/json"}));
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

function Heading({open,onClick,children,disabled}) {
  return <button type="button" className="backup-heading" aria-expanded={open} onClick={onClick} disabled={disabled}>
    {children}<ChevronDown size={16}/>
  </button>;
}

export default function Backup({auth,valuesHidden,disabled,legacy,onRemoveLegacy,onRestoreHoldings}) {
  const [open,setOpen]=useState(false);
  const [older,setOlder]=useState(false);
  const [locked,setLocked]=useState(null);
  const [pass,setPass]=useState("");
  const [preview,setPreview]=useState(null);
  const [saved,setSaved]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,say]=useState("");
  const file=useRef(null);

  function reset() {
    setPreview(null);
    setSaved(false);
    setLocked(null);
    setPass("");
    say("");
  }

  async function inspect(backup) {
    // Old position exports have no account or schema. Never fall back to
    // partial restore for an unrecognized or incomplete full backup.
    const positions=Array.isArray(backup) ? backup :
      backup && Object.keys(backup).every(k=>["holdings","exportedAt"].includes(k)) ? backup.holdings : null;
    if (positions) {
      if (!positions.length || !validHoldings(positions) || new Blob([JSON.stringify(positions)]).size>3700000)
        throw Error("Invalid or oversized holdings file. No changes made.");
      setPreview({before:await call(),positions});
    } else {
      if (!backup?.records || backup.schemaVersion!==1) throw Error("Unrecognized portfolio file.");
      if (backup.accountId!==auth.accountId) throw Error("This backup belongs to a different account.");
      await call("POST",{action:"validate",backup});
      setPreview({before:await call(),backup});
    }
    setLocked(null);
    setPass("");
  }

  async function run(action,source) {
    if (busy || disabled || valuesHidden) return;
    setBusy(true);
    say("");
    try {
      if (action==="export") {
        download((await call()).backup,"full");
        say("Download requested. Keep the file private.");
      } else if (action==="preview") {
        reset();
        if (!source || source.size>5400000) throw Error("Choose a portfolio JSON file up to 5.4 MB.");
        const text=await source.text();
        let data;
        try { data=JSON.parse(text); }
        catch { throw Error("Invalid JSON file. No changes made."); }
        if (data?.format==="portfolio-v1") setLocked(text);
        else await inspect(data);
      } else if (action==="unlock") {
        let backup;
        try {backup=await openBackup(locked,pass);}
        catch {throw Error("Check the original passphrase and file. No changes made.");}
        await inspect(backup);
      } else if (action==="recovery") {
        download(preview.before.backup,"before-restore");
        setSaved(true);
        say("Verify that the recovery file was saved before continuing.");
      } else if (action==="apply" && saved && window.confirm(preview.positions ?
        "Replace only the positions in this account?" : "Replace all previewed records in this account?")) {
        if (preview.positions) {
          onRestoreHoldings(preview.positions);
          reset();
          say("Holdings loaded. Check the save status at the top.");
          return;
        }
        await call("PUT",{expectedRevision:preview.before.revision,backup:preview.backup});
        try {localStorage.setItem("portfolio-session-change",crypto.randomUUID());} catch {}
        location.reload();
      }
    } catch(e) {
      if(action==="apply") reset();
      say(e.message);
    } finally { setBusy(false); }
  }

  const before=preview&&counts(preview.before.backup.records);
  const after=preview?.backup&&counts(preview.backup.records);
  return <section className="backup">
    <Heading open={open} disabled={busy} onClick={()=>{reset();setOpen(!open);setOlder(false);}}>
      <Archive size={14}/>Portfolio backup
    </Heading>
    {open && <div className="backup-body">
      {valuesHidden ? <p>Show values to manage backups.</p> :
        <fieldset disabled={busy||disabled}>
          <div className="backup-actions">
            <button className="backup-action primary" onClick={()=>run("export")}><Download size={14}/> Download</button>
            <button className="backup-action" onClick={()=>file.current.click()}><Upload size={14}/> Restore</button>
          </div>
          <input hidden type="file" aria-label="Portfolio file" accept=".json,application/json" ref={file}
            onChange={e=>{const source=e.target.files[0];e.target.value="";if(source)run("preview",source);}}/>
          <p>Unencrypted JSON. Keep it private. <InfoHelp title="Backup contents">
            Anyone with this file can read it.
            Includes saved positions, trades, tax links, income, splits, preferences, alerts, monthly history, plans and the feed owner’s review queue.
            Excludes logins, provider connections, raw payloads, device settings, caches and drafts.
            Restore a full backup to its original account. You can also select an older holdings file here.
          </InfoHelp></p>
          {disabled && <p>Wait for a confirmed save.</p>}
          {locked && <>
            <label>This older backup is encrypted. Enter its original passphrase.
              <input type="password" autoComplete="off" value={pass} onChange={e=>setPass(e.target.value)}/>
            </label>
            <button className="backup-action" onClick={()=>run("unlock")}>Preview file</button>
          </>}
          {preview && <>
            {preview.positions ? <>
              <p>Older holdings file · Account unknown. Only positions will be replaced. Trades, income and history stay unchanged.</p>
              <div className="amount-line"><span>Holdings</span><span>{before.Holdings} → {preview.positions.length}</span></div>
            </> : <>
              <p>Current → backup · {new Date(preview.backup.exportedAt).toLocaleString()}</p>
              {Object.keys(before).map(key=><div className="amount-line" key={key}><span>{key}</span><span>{before[key]} → {after[key]}</span></div>)}
              <p>Sections with changes · {Object.keys(preview.backup.records).filter(k=>
                JSON.stringify(preview.backup.records[k])!==JSON.stringify(preview.before.backup.records[k])).join(", ")||"None"}</p>
            </>}
            {!saved ? <button className="backup-action" onClick={()=>run("recovery")}>Save recovery copy</button> :
              <button className="backup-action primary" onClick={()=>run("apply")}>{preview.positions?"Replace positions":"Replace account records"}</button>}
          </>}
          {(preview||locked) && <button className="backup-action" onClick={reset}>Cancel</button>}
          {legacy && <>
            <Heading open={older} onClick={()=>setOlder(!older)}>Older device copy</Heading>
            {older && <>
              <p>This device has a separate copy of positions with matching IDs. Check it before removing it.</p>
              <div className="backup-actions">
                <button className="backup-action" onClick={()=>download({holdings:legacy,exportedAt:new Date().toISOString()},"legacy-holdings")}>Save positions</button>
                <button className="backup-action" onClick={()=>{if(confirm("Erase only the old copy on this device?")) onRemoveLegacy();}}>Remove copy</button>
              </div>
            </>}
          </>}
        </fieldset>}
      <div role="status">{busy?"Working…":message}</div>
    </div>}
  </section>;
}

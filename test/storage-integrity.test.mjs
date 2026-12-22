import {test,mock} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {sealBackup,openBackup} from "../src/lib/backupFile.js";
import {mergePositions} from "../src/lib/mergePositions.js";
import {validRequestBody} from "../lib/records.js";
import {PREFERENCE_DEFAULTS} from "../src/lib/rebalanceBudget.js";

const db=new Map();
let readError=false;
const redis={
  async get(k){if(readError)throw Error("disconnected"); return db.get(k)??null;},
  async mget(...keys){return keys.map(k=>db.get(k)??null);},
  async eval(script,n,...args){
    const keys=args.slice(0,n),current=args.slice(n,2*n),next=args.slice(2*n);
    assert.match(script,/GET/);
    if(!keys.every((k,i)=>(db.get(k)??"")===current[i]))return 0;
    if(n===3 && next.length===1){db.set(keys[0],next[0]);return 1;}
    assert.equal(keys.length,next.length);
    for(const [i,key] of keys.entries())next[i]?db.set(key,next[i]):db.delete(key);
    return 1;
  },
};
mock.module("../lib/auth.js",{exports:{authenticate:async req=>({ok:true,storageKey:req.owner+":holdings",accountId:req.owner,feedOwner:req.owner==="A"})}});
mock.module("../lib/redis.js",{exports:{getRedis:()=>redis}});
const {default:positions}=await import("../api/holdings.js");
const {default:ledger}=await import("../api/transactions.js");
const {default:history}=await import("../api/contributions-history.js");
const call=async(handler,body,resource,owner="A",method=body?"PUT":"GET")=>{
  const res={setHeader(){},status(n){this.code=n;return this;},json(body){this.body=body;}};
  await handler({method,owner,body,query:{resource}},res);
  return res;
};
const position={id:"pos1",ticker:"ABC",qty:1,price:5,target:50};
const tx={id:"a1",date:"2026-01-02",ticker:"ABC",side:"buy",qty:1,price:5,currency:"USD",assetClass:"Stocks"};
const payment={id:"inc",amount:3,kind:"interest",ticker:"ABC",date:"2026-03-02"};
const split={ticker:"ABC",date:"2026-03-01",numerator:2,denominator:1,status:"applied"};

test("pre-1.34 repurchases and cleared tax links load without rewriting the stored book",async()=>{
  db.clear();
  const sales=["sale1","sale2"].map(id=>({...tx,id,side:"sell",harvestSale:true}));
  const repurchase={...tx,id:"buy-again",date:"2026-02-20",harvestRebuySaleId:"",harvestRebuySaleIds:["sale1","sale2"]};
  const cleared={...tx,id:"cleared",harvestRebuySaleId:"",harvestRebuySaleIds:[]};
  const transactions=[...sales,repurchase,cleared];
  const savedAt="2026-03-05T12:00:00.000Z";
  const record={transactions,bondIncome:[payment],splitEvents:[split],savedAt};
  const raw=JSON.stringify(record);
  db.set("A:transactions",raw);
  const result=await call(ledger);
  assert.equal(result.code,200);
  assert.equal(result.body.historyAvailable,true);
  assert.deepEqual(result.body.transactions,transactions);
  assert.equal(validRequestBody({body:record}),true);
  const {backup}=(await call(positions,null,"backup")).body;
  assert.deepEqual(backup.records.transactions,record);
  assert.equal((await call(positions,{action:"validate",backup},"backup","A","POST")).code,200);
  assert.equal(db.get("A:transactions"),raw);
  const edited=transactions.map(t=>t===cleared?{...t,harvestRebuySaleId:null}:t);
  assert.equal((await call(ledger,{transactions:edited,expectedSavedAt:savedAt})).code,200);
  const after=(await call(ledger)).body;
  assert.deepEqual(after.transactions,edited);
  assert.deepEqual(after.bondIncome,[payment]);
  assert.deepEqual(after.splitEvents,[split]);
  assert.equal((await call(ledger,{transactions,expectedSavedAt:savedAt})).code,409);
});

test("only the unused legacy scalar may be empty and invalid books stay protected",async()=>{
  db.clear();
  for(const patch of [{id:""},{harvestRebuySaleId:" "},{harvestRebuySaleIds:[""]},
    {harvestLots:[{buyId:"",qty:1}]},{accountId:""},{simplefinId:""}]) {
    assert.equal(validRequestBody({body:{transactions:[{...tx,...patch}]}}),false);
  }
  for(const [code,bad] of [["RECORDS",{transactions:[{...tx,id:""}]}],
    ["INCOME",{bondIncome:[{...payment,amount:"private-value"}]}],
    ["SPLITS",{splitEvents:[{...split,denominator:0}]}]]) {
    const raw=JSON.stringify({transactions:[tx],...bad});
    db.set("A:transactions",raw);
    const result=await call(ledger);
    assert.equal(result.code,503);
    assert.equal(result.body.code,code);
    assert.deepEqual(Object.keys(result.body).sort(),["code","error"]);
    assert.doesNotMatch(result.body.error,/private-value|ABC/);
    assert.equal((await call(ledger,{transactions:[],expectedSavedAt:null})).code,503);
    assert.equal(db.get("A:transactions"),raw);
  }
});

test("concurrent first writes require the loaded revision, including null",async()=>{
  db.clear();
  for(const [handler,field,row] of [[positions,"holdings",position],[ledger,"transactions",tx]]) {
    assert.equal((await call(handler,{[field]:[row]})).code,400);
    const write=qty=>call(handler,{expectedSavedAt:null,[field]:[{...row,qty}]});
    const results=await Promise.all([write(1),write(2)]);
    assert.deepEqual(results.map(r=>r.code).sort(),[200,409]);
    assert.equal((await call(handler)).body[field][0].qty,results[0].code===200?1:2);
    assert.equal((await call(handler,undefined,undefined,"B")).body.exists,false);
    assert.equal((await write(3)).code,409);
    db.set("A:"+field,"{corrupt");
    assert.equal((await call(handler)).code,503);
    assert.equal((await write(3)).code,503);
    assert.equal(db.get("A:"+field),"{corrupt");
  }
});
test("failed reads, partial updates and same approval replay preserve financial history",async()=>{
  db.clear();
  db.set("A:transactions",JSON.stringify({transactions:[],bondIncome:[payment],splitEvents:[split]}));
  const patch={expectedSavedAt:null,transactions:[tx]};
  const before=db.get("A:transactions");
  readError=true;
  assert.equal((await call(ledger,patch)).code,503);
  assert.equal(db.get("A:transactions"),before);
  readError=false;
  db.set("A:fidelity-pending",JSON.stringify({transactions:[tx],revision:"r"}));
  patch.pendingPatch={expectedRevision:"old",transactions:[]};
  assert.equal((await call(ledger,patch)).code,409);
  assert.equal(db.get("A:transactions"),before);
  patch.pendingPatch.expectedRevision="r";
  assert.equal((await call(ledger,patch,undefined,"B")).code,403);
  assert.equal((await call(ledger,patch)).code,200);
  assert.equal((await call(ledger,patch)).code,409);
  assert.deepEqual(JSON.parse(db.get("A:fidelity-pending")).transactions,[]);
  const current=(await call(ledger)).body;
  assert.deepEqual(current.transactions,[tx]);
  assert.deepEqual(current.bondIncome,[payment]);
  assert.deepEqual(current.splitEvents,[split]);
});
test("restore validates account, all eight sections and lot links before atomic replacement",async()=>{
  db.clear();
  const savedAt="2026-02-01T00:00:00.000Z";
  const sale={...tx,id:"sale",date:"2026-01-07",side:"sell",price:4,harvestSale:true,harvestLots:[{buyId:tx.id,qty:1}]};
  const br={...tx,id:"br",ticker:"TEST3",assetClass:"BRA Stocks",currency:"BRL",price:570,effectiveFxRate:5};
  const book=[{...tx,accountId:"a",simplefinId:"provider",rawFields:["private raw data"]},sale,br];
  const uuid=randomUUID();
  const records={
    holdings:{holdings:[position],savedAt},
    transactions:{transactions:book,bondIncome:[payment],splitEvents:[split],savedAt},
    "contributions-history":{"2026-01":{planTotal:600,invested:100,extras:[{name:"gift",amount:50}],savedAt}},
    "networth-history":{"2026-01":{value:603,savedAt}},
    "alerts-read":{readIds:["seen"],savedAt},
    "holdings-preferences:v1":{preferences:PREFERENCE_DEFAULTS,revision:uuid},
    "fidelity-pending":{dismissedUnmapped:["old"],bondBindings:{Example:"ABC"},revision:uuid},
    planning:{plan:{annualGoalCents:50000,months:{}},revision:uuid},
  };
  for (const [key,value] of Object.entries(records)) db.set("A:"+key,JSON.stringify(value));
  const get=()=>call(positions,undefined,"backup");
  const source=await get();
  assert.equal(source.code,200);
  const {backup}=source.body;
  assert.equal(JSON.stringify(backup).includes("private raw data"),false);
  assert.equal((await call(positions,{action:"validate",backup},"backup","A","POST")).code,200);
  assert.equal((await call(positions,{action:"validate",backup},"backup","B","POST")).code,400);
  const secret="a synthetic phrase";
  const file=await sealBackup(backup,secret);
  assert.doesNotMatch(file,/provider|ABC|phrase/);
  assert.deepEqual(await openBackup(file,secret),backup);
  await assert.rejects(openBackup(file,"a different phrase"));
  const changed=JSON.parse(file);
  changed.data=(changed.data[0]==="a"?"b":"a")+changed.data.slice(1);
  await assert.rejects(openBackup(JSON.stringify(changed),secret));
  db.clear();
  const empty=(await get()).body;
  for (const invalidate of [r=>delete r.holdings,r=>r.transactions.transactions.shift(),r=>r.transactions.transactions[2].currency="other",r=>r.holdings.holdings[0].qty=null]) {
    const bad=structuredClone(backup);
    invalidate(bad.records);
    assert.equal((await call(positions,{expectedRevision:empty.revision,backup:bad},"backup")).code,400);
    assert.equal(db.size,0);
  }
  const put=()=>call(positions,{expectedRevision:empty.revision,backup},"backup");
  assert.deepEqual((await Promise.all([put(),put()])).map(r=>r.code).sort(),[200,409]);
  assert.equal(db.size,8);
  const restored=(await get()).body;
  const current=restored.backup.records;
  assert.deepEqual(current.transactions.transactions,backup.records.transactions.transactions);
  assert.deepEqual(current.transactions.bondIncome,[payment]);
  assert.deepEqual(current.transactions.splitEvents,[split]);
  assert.deepEqual(current.holdings.holdings,[position]);
  assert.deepEqual(current.planning.plan,records.planning.plan);
  assert.notEqual(current.planning.revision,uuid);
  assert.deepEqual(current["fidelity-pending"].bondBindings,{Example:"ABC"});
  assert.equal((await call(positions,{expectedRevision:restored.revision,backup:empty.backup},"backup")).code,200);
  assert.equal(db.size,0);
});
test("valuation must reference both confirmed books and a complete total",async()=>{
  db.clear();
  const holdingsRevision=(await call(positions,{expectedSavedAt:null,holdings:[position]})).body.savedAt;
  const body={month:"2026-05",value:100,holdingsRevision,transactionsRevision:null,complete:true};
  const store=input=>call(history,input,"networth-history");
  assert.equal((await store(body)).code,200);
  assert.equal((await store({...body,value:1,complete:false})).code,400);
  assert.equal((await store({...body,value:1,holdingsRevision:"older"})).code,409);
  await call(ledger,{expectedSavedAt:null,transactions:[tx]});
  assert.equal((await store({...body,value:1})).code,409);
  assert.equal(JSON.parse(db.get("A:networth-history"))["2026-05"].value,100);
  assert.equal((await call(history,{month:"2026-05",snapshot:{planTotal:1}})).code,400);
});
test("guard rejects invalid dates, ticker batches, currency and duplicated IDs",()=>{
  for(const body of [{transactions:[tx,tx]},{transactions:[{...tx,date:"2026-02-29"}]},
    {transactions:[{...tx,currency:"EUR"}]},{tickers:Array(251).fill("ABC")},{tickers:[""]}])
    assert.equal(validRequestBody({body}),false);
  assert.equal(validRequestBody({body:{transactions:[tx],bondIncome:[payment],splitEvents:[split]}}),true);
});
test("draft reapplication preserves remote-only edits and flags collisions",()=>{
  const latest={...position,target:45,price:12};
  const draft={...position,target:80};
  const result=mergePositions([position],[draft],[latest]);
  assert.deepEqual(result.merged,[{...draft,price:12}]);
  assert.deepEqual(result.conflicts,["ABC · target"]);
});
test("a bad pending row, orphaned tax link or malformed snapshot cannot change stored records",async()=>{
  db.clear();
  const submit=transactions=>call(ledger,{transactions,expectedSavedAt:null});
  assert.equal((await submit([{...tx,harvestRebuySaleIds:["missing"]}])).code,400);
  assert.equal((await submit([{...tx,side:"sell",harvestLots:[{buyId:"other",qty:1}]}])).code,400);
  for (const patch of [{transactions:[{...tx,date:"2026-02-29"}]}, {transactions:[{...tx,qty:0}]},
      {bondIncome:[{...payment,amount:"3"}]}, {bondHoldings:[{description:"Bond",marketValue:"0"}]},
      {balanceCandidates:[{kind:"cash",proposed:0,asOf:"invalid"}]}]) {
    const result=await call(ledger,{transactions:[tx],expectedSavedAt:null,pendingPatch:{...patch,expectedRevision:null}});
    assert.equal(result.code,400);
  }
  for (const snapshot of [{planTotal:1},{planTotal:1,invested:2,extras:[{}]}]) {
    assert.equal((await call(history,{month:"2026-05",expectedPlanRevision:null,snapshot})).code,400);
  }
  assert.equal(db.size,0);
});

test("mapped feed rows survive the backup round trip without raw diagnostics",async()=>{
  db.clear();
  const {mapSimplefinPayload}=await import("../lib/simplefin-map.js");
  const mapped=mapSimplefinPayload({accounts:[{
    id:"demo",name:"Example",org:{name:"Fidelity Investments"},currency:"USD",
    "balance-date":1753000000,"available-balance":"5.31",holdings:[],
    transactions:[
      {id:"credit",posted:1752900000,amount:"12.34",description:"DIVIDEND RECEIVED EXAMPLE (ABC) (Cash)"},
      {id:"unknown",posted:1752900000,amount:"2.50",description:"Example"}
    ]
  }]});
  assert.equal(mapped.bondIncome.length,1);
  assert.equal(mapped.unmapped.length,1);
  assert.equal(mapped.balanceCandidates.length,1);
  const {bondIncome,unmapped,balanceCandidates}=mapped;
  unmapped[0].rawFields={note:"omitted"};
  db.set("A:fidelity-pending",JSON.stringify({revision:"example",bondIncome,unmapped,balanceCandidates}));
  const {backup}= (await call(positions,null,"backup")).body;
  assert.equal(JSON.stringify(backup).includes("rawFields"),false);
  db.clear();
  const {revision}= (await call(positions,null,"backup")).body;
  assert.equal((await call(positions,{backup,expectedRevision:revision},"backup")).code,200);
  const restored=JSON.parse(db.get("A:fidelity-pending"));
  assert.deepEqual(restored.bondIncome,bondIncome);
  assert.deepEqual(restored.balanceCandidates,balanceCandidates);
  assert.equal(restored.unmapped[0].simplefinId,"unknown");
});

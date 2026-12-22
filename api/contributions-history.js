import { randomUUID } from 'node:crypto';
import { getRedis } from '../lib/redis.js';
import { compareAndSet } from '../lib/redis-compare-and-set.js';
import { authenticate } from '../lib/auth.js';
import { handlePlanning } from '../lib/planning.js';
import { object, label, money, month, parseBook, nextTimestamp } from '../lib/records.js';

// A valuation is valid only for the versions used to compute it.
const storeValuation = `
for i=1,3 do
  if (redis.call('GET',KEYS[i]) or '') ~= ARGV[i] then return 0 end
end
redis.call('SET',KEYS[1],ARGV[4])
return 1`;

export default async function handler(req,res) {
  res.setHeader?.('Cache-Control','private, no-store');
  const auth=await authenticate(req);
  if (!auth.ok) return res.status(auth.status).json({error:auth.error});
  const bad=()=>res.status(400).json({error:'Invalid history data or missing revision.'});
  const conflict=()=>res.status(409).json({error:'History changed. Reload before saving.'});
  const resource=req.query?.resource ?? 'contributions-history';
  const body=req.body || {};
  try {
    const redis=getRedis();
    if (resource==='planning') return await handlePlanning(req,res,auth,redis);
    if (!['alerts-read','networth-history','contributions-history'].includes(resource)) return bad();
    if (!['GET','PUT'].includes(req.method)) return res.status(405).json({error:'Method not allowed.'});
    const key=auth.storageKey.replace(/:holdings$/,':'+resource);
    const metadata={method:auth.method,email:auth.email,admin:auth.admin};
    if (resource==='alerts-read') {
      const validIds=ids=>Array.isArray(ids) && ids.every(s=>label(s,500));
      for (let attempt=0; attempt<3; attempt++) {
        const raw=await redis.get(key);
        const stored=raw===null ? [] : JSON.parse(raw);
        const ids=Array.isArray(stored) ? stored : stored.readIds;
        if (!validIds(ids)) throw Error('Invalid history');
        if (req.method==='GET') return res.status(200).json({...metadata,exists:raw!==null,readIds:ids,savedAt:stored.savedAt||null});
        if (!validIds(body.add) || body.add.length>200) return bad();
        const updated={readIds:[...new Set([...body.add,...ids])].slice(0,200),savedAt:nextTimestamp(stored.savedAt)};
        if (await compareAndSet(redis,key,raw,JSON.stringify(updated))) return res.status(200).json({ok:true,...updated});
      }
      return conflict();
    }
    const prev=await redis.get(key);
    const stored=prev===null ? {} : JSON.parse(prev);
    const history=object(stored) && 'history' in stored ? stored.history : stored;
    if (!object(history) || !Object.entries(history).every(([k,v])=>month(k) && object(v))) throw Error('Invalid history');
    if (req.method==='GET') return res.status(200).json({...metadata,exists:prev!==null,history,savedAt:stored.savedAt||null});
    const m=body.month;
    if (!month(m)) return bad();
    const previous=history[m];
    const savedAt=nextTimestamp(previous?.savedAt);
    if (resource==='networth-history') {
      if (!money(body.value) || body.value<0 || body.complete!==true || !body.holdingsRevision || !('transactionsRevision' in body)) return bad();
      const txKey=auth.storageKey.replace(/:holdings$/,':transactions');
      const [h,t]=await redis.mget(auth.storageKey,txKey);
      if (parseBook(h,'holdings').savedAt!==body.holdingsRevision ||
          parseBook(t,'transactions').savedAt!==body.transactionsRevision) return conflict();
      history[m]={value:body.value,savedAt};
      if (!(await redis.eval(storeValuation,3,key,auth.storageKey,txKey,prev||'',h||'',t||'',JSON.stringify(history)))) return conflict();
      return res.status(200).json({ok:true,savedAt});
    }
    const {expectedPlanRevision:expected,snapshot,reconcileInvested={}}=body;
    if ((expected!==null && !label(expected,64)) || !object(snapshot) || !object(reconcileInvested) ||
        !money(snapshot.planTotal) || !money(snapshot.invested) ||
        ['monthlyFixed','dividends','dellSale'].some(k=>snapshot[k]!=null && !money(snapshot[k])) ||
        ['planComplete','dividendAmountAvailable'].some(k=>snapshot[k]!=null && typeof snapshot[k]!=='boolean') ||
        (snapshot.dellSaleMode!=null && !['previous-month','manual'].includes(snapshot.dellSaleMode)) ||
        (snapshot.extras!=null && (!Array.isArray(snapshot.extras) || snapshot.extras.length>1000 ||
          snapshot.extras.some(e=>!object(e) || typeof e.name!=='string' || e.name.length>8192 || !money(e.amount))))) return bad();
    if (expected!==(previous?.planRevision || previous?.savedAt || null)) return conflict();
    for (const [k,v] of Object.entries(reconcileInvested)) {
      if (!month(k) || !money(v)) return bad();
      if (k<m && history[k]) history[k]={...history[k],invested:v};
    }
    const planRevision=randomUUID();
    history[m]={...snapshot,savedAt,planRevision};
    if (!await compareAndSet(redis,key,prev,JSON.stringify(history))) return conflict();
    return res.status(200).json({ok:true,savedAt,planRevision});
  } catch {
    return res.status(503).json({error:'Could not verify history. Reload to try again.'});
  }
}

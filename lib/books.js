import { validateImportedTaxLinks } from '../src/lib/taxLinkGuards.js';
import { authenticate } from './auth.js';
import { getRedis } from './redis.js';
import { compareAndSet } from './redis-compare-and-set.js';
import { compareAndSetApproval, validPendingPatch } from './pending-record.js';
import { BookFormatError, parseBook, nextTimestamp } from './records.js';

export function bookHandler(field, resources={}) {
  return async function handler(req,res) {
    res.setHeader?.('Cache-Control','private, no-store');
    const auth=await authenticate(req);
    if (!auth.ok) return res.status(auth.status).json({error:auth.error});
    try {
      const redis=getRedis();
      const resource=req.query?.resource;
      if (resource!=null) {
        if (!Object.hasOwn(resources,resource)) return res.status(400).json({error:'Unknown resource.'});
        return await resources[resource](req,res,auth,redis);
      }
      if (!['GET','PUT'].includes(req.method)) return res.status(405).json({error:'Method not allowed.'});
      const key=auth.storageKey.replace(/:holdings$/,':'+field);
      const raw=await redis.get(key);
      const book=parseBook(raw,field);
      if (req.method==='GET') return res.status(200).json({
        ...book,exists:raw!==null,historyAvailable:true,method:auth.method,email:auth.email,admin:auth.admin,
      });
      const body=req.body||{};
      if (!Object.hasOwn(body,'expectedSavedAt') || !Array.isArray(body[field])) return res.status(400).json({error:'Read the current version before saving.'});
      const conflict=()=>res.status(409).json({error:'Records changed. Review the latest version before saving.'});
      if (book.savedAt!==body.expectedSavedAt) return conflict();
      const savedAt=nextTimestamp(book.savedAt);
      const data={...book,[field]:body[field],savedAt};
      if (field==='transactions') {
        for (const k of ['bondIncome','splitEvents']) if (k in body) data[k]=body[k];
      }
      const next=JSON.stringify(data);
      if (Buffer.byteLength(next)>3700000) return res.status(413).json({error:'Too many records.'});
      try { parseBook(next,field); } catch { return res.status(400).json({error:'Check record IDs, quantities, dates and currencies.'}); }
      if (body.pendingPatch && (field!=='transactions' || !auth.feedOwner)) return res.status(403).json({error:'Feed owner only.'});
      if (field==='transactions' && validateImportedTaxLinks(data.transactions)) return res.status(400).json({error:'Review tax links and lot quantities.'});
      if (body.pendingPatch && !validPendingPatch(body.pendingPatch)) return res.status(400).json({error:'Invalid import records.'});
      const ok=body.pendingPatch ? await compareAndSetApproval(redis,key,raw,next,body.pendingPatch)
        : await compareAndSet(redis,key,raw,next);
      return ok ? res.status(200).json({ok:true,savedAt}) : conflict();
    } catch (error) {
      const code = error instanceof BookFormatError ? error.code : 'STORAGE';
      return res.status(503).json({code, error:'Unable to verify stored data. Changes were not confirmed.'});
    }
  };
}

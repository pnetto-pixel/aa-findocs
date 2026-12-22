import { getRedis } from '../lib/redis.js';
import { authenticate, generationKey, emailStorageKey } from '../lib/auth.js';

const invited='portfolio:allowlist', revoked='portfolio:removed';
const config=key=>(process.env[key]||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean);
const grant=`
redis.call('SADD',KEYS[1],ARGV[1])
redis.call('SREM',KEYS[2],ARGV[1])
return 1`;
const revoke=`
if redis.call('SISMEMBER',KEYS[1],ARGV[1])==0 then return 0 end
redis.call('INCR',KEYS[3])
redis.call('SREM',KEYS[1],ARGV[1])
redis.call('SADD',KEYS[2],ARGV[1])
return 1`;
// Check that a fresh invitation has not been granted during the scan.
const purge=`
if redis.call('SISMEMBER',KEYS[1],ARGV[1])==1 or redis.call('SISMEMBER',KEYS[2],ARGV[1])==0 then return 0 end
if #KEYS>2 then redis.call('DEL',unpack(KEYS,3)) end
redis.call('SREM',KEYS[2],ARGV[1])
return 1`;

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const auth=await authenticate(req);
  if (!auth.ok) return res.status(auth.status).json({error:auth.error});
  if (!auth.admin) return res.status(403).json({error:'Admin only.'});
  try {
    const redis=getRedis(),admins=config('ADMIN_EMAILS'),env=config('ALLOWED_EMAILS');
    if (req.method==='GET') {
      const roles=new Map();
      for (const [role,emails] of [['revoked',await redis.smembers(revoked)],['invited',await redis.smembers(invited)],['env',env],['admin',admins]]) {
        for (const email of emails) roles.set(email,role);
      }
      return res.status(200).json({users:[...roles].sort().map(([email,role])=>({email,role}))});
    }
    if (!['DELETE','POST'].includes(req.method)) return res.status(405).json({error:'Method not allowed.'});
    const {email:input,confirmation,action}=req.body||{};
    const email=typeof input==='string' ? input.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254) return res.status(400).json({error:'Invalid email.'});
    if (admins.includes(email)||env.includes(email)) return res.status(400).json({error:'Account managed by configuration.'});
    let result;
    if (req.method==='POST') result=await redis.eval(grant,2,invited,revoked,email);
    else if (action==='revoke') result=await redis.eval(revoke,3,invited,revoked,generationKey(email),email);
    else if (action==='purge' && confirmation===email) {
      if (!await redis.sismember(revoked,email)) return res.status(409).json({error:'Revoke access first.'});
      const pattern=emailStorageKey(email).replace(/:holdings$/,':*');
      let cursor='0';
      const keys=new Set();
      do {
        const [next,found]=await redis.scan(cursor,'MATCH',pattern,'COUNT',200);
        cursor=String(next);
        for (const k of found) keys.add(k);
      } while (cursor!=='0');
      result=await redis.eval(purge,keys.size+2,invited,revoked,...keys,email);
    } else return res.status(400).json({error:'Confirm the action and account.'});
    if (!result) return res.status(409).json({error:'Access changed. Refresh users.'});
    return res.status(200).json({ok:true});
  } catch { return res.status(503).json({error:'Cannot confirm change. Refresh users.'}); }
}

import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getRedis } from './redis.js';
import { validRequestBody } from './records.js';

const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const COOKIE = '__Host-portfolio';
const LIFE = 12 * 3600;
const digest = s => createHash('sha256').update(s).digest('hex');
const id = () => randomBytes(32).toString('base64url');
const list = key => (process.env[key] || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
export const emailStorageKey = email => 'portfolio:email:' + digest(email.toLowerCase()).slice(0,16) + ':holdings';
export const passwordStorageKey = password => 'portfolio:pwd:' + digest(password).slice(0,16) + ':holdings';
export const generationKey = email => 'portfolio:revoked:' + digest(email);
export const isAdmin = email => !!email && list('ADMIN_EMAILS').includes(email);
export const isEmailAllowed = async email => !!email && (isAdmin(email) || list('ALLOWED_EMAILS').includes(email)
  || !!await getRedis().sismember('portfolio:allowlist',email));

export function feedOwner(email) {
  const admins = list('ADMIN_EMAILS');
  const owner = process.env.SIMPLEFIN_OWNER_EMAIL?.trim().toLowerCase() || (admins.length === 1 ? admins[0] : null);
  return isAdmin(email) && owner === email;
}

const fail = (status=401, error='Please sign in again.') => ({ok:false,status,error});
const cookieKey = token => 'portfolio:session:' + digest(token);
function cookie(req) {
  return (req.headers.cookie || '').match(/(?:^|;\s*)__Host-portfolio=([\w-]{43})(?:;|$)/)?.[1];
}
function setCookie(res, token='') {
  res.setHeader('Set-Cookie', COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(token ? LIFE : 0));
}

export function requestGuard(req) {
  const h = req.headers||{};
  if (h['x-portfolio-client'] !== '1' || (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin')) return fail(403,'Invalid request origin.');
  if (req.method !== 'GET') {
    const host = h.host;
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    if (!host || !(h.origin === 'https://'+host || (local && h.origin === 'http://'+host))) return fail(403,'Invalid request origin.');
    if (req.body != null && req.body !== '' && !/^application\/json\b/i.test(h['content-type']||'')) return fail(415,'JSON required.');
    if (Number(h['content-length']) > 4000000) return fail(413,'Request too large.');
  }
  return null;
}

const countScript = `local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end
return n`;
async function limited(redis,scope,seconds,max) {
  return Number(await redis.eval(countScript,1,'portfolio:limits:'+scope,seconds)) > max;
}

export async function verifyGoogleToken(token, keys=jwks) {
  const audience = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!audience) throw new Error('Sign-in unavailable');
  const {payload} = await jwtVerify(token,keys,{
    issuer:['accounts.google.com','https://accounts.google.com'], audience,
    algorithms:['RS256'], requiredClaims:['exp','iat','sub','email','email_verified'],
  });
  if (payload.email_verified !== true || typeof payload.email !== 'string' || !payload.email ||
      typeof payload.sub !== 'string' || !payload.sub || (payload.azp && payload.azp !== audience)) throw new Error('Unverified identity');
  return payload;
}

// Bind once without moving financial keys. An email cannot silently change
// Google subjects, nor can a new email inherit another subject's portfolio.
const bindIdentity = `local a=redis.call('GET',KEYS[1])
local b=redis.call('GET',KEYS[2])
if (a and a~=ARGV[1]) or (b and b~=ARGV[2]) then return 0 end
redis.call('SET',KEYS[1],ARGV[1])
redis.call('SET',KEYS[2],ARGV[2])
return 1`;
export async function createSession(req,res) {
  const redis = getRedis();
  const ip = String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown');
  if (await limited(redis,'login:'+digest(ip),900,20)) return fail(429,'Too many attempts. Try later.');
  const {googleToken,password} = req.body || {};
  let account;
  if (typeof googleToken === 'string' && googleToken.length < 8192) {
    if (!process.env.GOOGLE_CLIENT_ID?.trim()) return fail(503,'Google sign-in unavailable.');
    let claims;
    try { claims = await verifyGoogleToken(googleToken); } catch { return fail(401,'Google sign-in failed.'); }
    const email = claims.email.trim().toLowerCase();
    const generation = await redis.get(generationKey(email));
    if (!await isEmailAllowed(email)) return fail(403,'Account not invited.');
    const key = emailStorageKey(email);
    if (!await redis.eval(bindIdentity,2,'portfolio:identity:'+digest(claims.sub),'portfolio:subject:'+digest(email),key,digest(claims.sub)))
      return fail(403,'Account link requires review.');
    account = {kind:'google', email, generation, name:claims.name, picture:claims.picture, storageKey:key};
  } else {
    const expected = process.env.APP_PASSWORD;
    if (!expected || typeof password !== 'string' || !password.trim() || password.length>512 ||
        !timingSafeEqual(Buffer.from(digest(expected)),Buffer.from(digest(password.trim())))) return fail(401,'Sign-in failed.');
    account = {kind:'password', storageKey:passwordStorageKey(expected), email:null};
  }
  const token = id(), old = cookie(req);
  account.context = id();
  account.expiresAt = Date.now()+LIFE*1000;
  await redis.set(cookieKey(token),JSON.stringify(account),'EX',LIFE);
  if (old) await redis.del(cookieKey(old));
  setCookie(res,token);
  return sessionDetails(account);
}

function sessionDetails(session) {
  return {...session,ok:true,method:session.kind,admin:isAdmin(session.email),feedOwner:feedOwner(session.email),
    accountId:digest(session.storageKey).slice(0,32)};
}
export async function closeSession(req,res) {
  const token = cookie(req);
  setCookie(res);
  if (token) await getRedis().del(cookieKey(token));
}

export async function authenticate(req, bootstrap=false) {
  const invalid = requestGuard(req);
  if (invalid) return invalid;
  const token = cookie(req);
  if (!token) return fail();
  try {
    const redis = getRedis();
    const session = JSON.parse(await redis.get(cookieKey(token)) || 'null');
    if (!session || !(session.expiresAt > Date.now())) return fail();
    if (!bootstrap && req.headers['x-portfolio-context'] !== session.context) return fail(401,'Session changed.');
    if (session.kind === 'google') {
      if (!process.env.GOOGLE_CLIENT_ID || !await isEmailAllowed(session.email) ||
          await redis.get(generationKey(session.email)) !== session.generation) return fail(403,'Access revoked.');
    } else if (session.kind !== 'password' || !process.env.APP_PASSWORD || session.storageKey !== passwordStorageKey(process.env.APP_PASSWORD)) return fail();
    if (await limited(redis,'api:'+digest(session.storageKey),60,360)) return fail(429,'Too many requests. Try again shortly.');
    if (!validRequestBody(req)) return fail(400,'Invalid request data.');
    return sessionDetails(session);
  } catch { return fail(503,'Session service unavailable.'); }
}

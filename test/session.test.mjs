import { test,mock } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { createHash } from "node:crypto";

const values=new Map(),invited=new Set(),revoked=new Set();
const redis={
  get:async k=>values.get(k)??null,
  set:async (k,v)=>values.set(k,v),
  del:async k=>values.delete(k),
  smembers:async key=>[...(key.endsWith("removed")?revoked:invited)],
  sismember:async (key,email)=>Number((key.endsWith("removed")?revoked:invited).has(email)),
  async eval(script,n,...args) {
    const [key,,generation]=args,[email]=args.slice(n);
    if(script.includes("EXPIRE")) { const count=(values.get(key)||0)+1; values.set(key,count);return count; }
    if(script.includes("INCR")) {
      if(!invited.has(email))return 0;
      values.set(generation,"1");invited.delete(email);revoked.add(email);return 1;
    }
    if(script.includes("unpack")) {
      if(!revoked.has(email)||invited.has(email))return 0;
      for(const k of args.slice(2,n))values.delete(k);
      revoked.delete(email);return 1;
    }
    if(script.includes("SADD")) {invited.add(email);revoked.delete(email);return 1;}
    throw Error("unexpected script");
  },
  scan:async (_,mode,pattern)=>["0",[...values.keys()].filter(k=>k.startsWith(pattern.slice(0,-1)))],
};
mock.module("../lib/redis.js",{namedExports:{getRedis:()=>redis}});
const auth=await import("../lib/auth.js");
const {default:session}=await import("../api/session.js");
const {default:users}=await import("../api/users.js");
const {default:feed}=await import("../api/fidelity-pending.js");
const headers={host:"app.test",origin:"https://app.test","x-portfolio-client":"1","content-type":"application/json"};
const call=async(handler,method,body,extra={})=>{
  const response={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(data){this.data=data;}};
  await handler({headers:{...headers,...extra},method,body,query:{}},response);
  return response;
};
function fakeGoogle(email,letter) {
  const token=letter.repeat(43);
  const key="portfolio:session:"+createHash("sha256").update(token).digest("hex");
  values.set(key,JSON.stringify({kind:"google",email,storageKey:auth.emailStorageKey(email),
    generation:null,context:"context-"+letter,expiresAt:Date.now()+100000}));
  return {cookie:"__Host-portfolio="+token,"x-portfolio-context":"context-"+letter};
}

test("Google authentication requires the configured app, issuer, verified address, subject and expiry",async()=>{
  delete process.env.GOOGLE_CLIENT_ID;
  assert.equal((await call(session,"POST",{googleToken:"sample"})).code,503);
  const keys=await generateKeyPair("RS256");
  const make=(claims={})=>new SignJWT({email:"user@example.test",email_verified:true,sub:"example",
    iss:"https://accounts.google.com",exp:Math.floor(Date.now()/1000)+30,aud:"client-id",...claims})
    .setProtectedHeader({alg:"RS256"}).setIssuedAt().sign(keys.privateKey);
  await assert.rejects(auth.verifyGoogleToken(await make(),keys.publicKey));
  process.env.GOOGLE_CLIENT_ID="client-id";
  assert.equal((await auth.verifyGoogleToken(await make(),keys.publicKey)).sub,"example");
  for(const bad of [{aud:"other"},{iss:"other"},{exp:1},{exp:undefined},{email_verified:false},{sub:""}])
    await assert.rejects(auth.verifyGoogleToken(await make(bad),keys.publicKey));
});
test("opaque cookie, write origin, tab binding, logout and disabled password",async()=>{
  process.env.APP_PASSWORD="temporary-example";
  const input={password:process.env.APP_PASSWORD};
  assert.equal((await call(session,"POST",input,{origin:"https://other.test"})).code,403);
  assert.equal((await call(session,"POST",input,{"content-type":"text/plain"})).code,415);
  const login=await call(session,"POST",input);
  assert.equal(login.code,200);
  const cookie=login.headers["Set-Cookie"];
  assert.match(cookie,/^__Host-portfolio=.{43}; Path=\/; Secure; HttpOnly; SameSite=Lax;/);
  assert.doesNotMatch(JSON.stringify(login.data),/temporary-example|passwordHash|storageKey|googleToken/);
  const req={method:"GET",headers:{...headers,cookie:cookie.split(";")[0],"x-portfolio-context":login.data.context}};
  assert.equal((await auth.authenticate(req)).ok,true);
  assert.equal((await auth.authenticate({...req,headers:{...req.headers,"x-portfolio-context":"another"}})).status,401);
  assert.equal((await call(users,"GET",undefined,req.headers)).code,403);
  const before=process.env.APP_PASSWORD;
  delete process.env.APP_PASSWORD;
  assert.equal((await auth.authenticate(req)).status,401);
  process.env.APP_PASSWORD=before;
  assert.equal((await call(session,"DELETE",undefined,req.headers)).code,200);
  assert.equal((await auth.authenticate(req)).status,401);
  assert.equal((await call(session,"GET")).code,401);
});
test("revoking invitations preserves history, invalidates sessions on re-invite and separates irreversible erase",async()=>{
  process.env.ADMIN_EMAILS="first@example.test,second@example.test";
  process.env.ALLOWED_EMAILS="config@example.test";
  process.env.GOOGLE_CLIENT_ID="client-id";
  delete process.env.SIMPLEFIN_OWNER_EMAIL;
  const email="guest@example.test", key=auth.emailStorageKey(email);
  const admin=fakeGoogle("first@example.test","a"),other=fakeGoogle("second@example.test","b");
  const guest=fakeGoogle(email,"c");
  assert.equal(auth.feedOwner("first@example.test"),false);
  process.env.SIMPLEFIN_OWNER_EMAIL="first@example.test";
  assert.equal(auth.feedOwner("first@example.test"),true);
  assert.equal((await call(feed,"GET",undefined,other)).code,403);
  assert.equal((await call(users,"POST",{email},admin)).code,200);
  assert.equal((await call(feed,"GET",undefined,guest)).code,403);
  assert.equal((await call(session,"GET",undefined,guest)).code,200);
  values.set(key,"saved");
  const purge={action:"purge",email,confirmation:email};
  assert.equal((await call(users,"DELETE",purge,admin)).code,409);
  for(const e of ["first@example.test","config@example.test"])
    assert.equal((await call(users,"DELETE",{...purge,email:e,confirmation:e},admin)).code,400);
  assert.equal((await call(users,"DELETE",{action:"revoke",email},admin)).code,200);
  assert.equal(values.get(key),"saved");
  assert.equal((await call(session,"GET",undefined,guest)).code,403);
  await call(users,"POST",{email},admin);
  assert.equal((await call(session,"GET",undefined,guest)).code,403);
  await call(users,"DELETE",{action:"revoke",email},admin);
  assert.equal((await call(users,"DELETE",{action:"purge",email},admin)).code,400);
  assert.equal((await call(users,"DELETE",purge,admin)).code,200);
  assert.equal(values.has(key),false);
});

import {expect} from "@playwright/test";
import {PREFERENCE_DEFAULTS} from "../src/lib/rebalanceBudget.js";
export const holding={id:"demo-holding",ticker:"AAA",assetClass:"Stocks",price:15,qty:17,target:100,lastUpdated:new Date().toISOString()};
export const trade={id:"demo-trade",ticker:"AAA",assetClass:"Stocks",price:15,qty:17,side:"buy",date:"2026-03-16",currency:"USD"};

export async function mockApp(page,settings={}) {
  const recorded={errors:[],calls:[],writes:[],...settings};
  page.on("pageerror",e=>{recorded.errors.push(e.message);console.error(e.stack);});
  await page.route("**/*",async route=>{
    const req=route.request();
    const url=new URL(req.url());
    const path=url.pathname;
    if(url.hostname!=="127.0.0.1") return route.abort();
    if(!path.startsWith("/api/")) return route.continue();
    const {holdings=[],transactions=[],admin=false,account="demo",context="test-context"}=recorded;
    const resource=url.searchParams.get("resource");
    const send=(json,status=200)=>route.fulfill({json,status});
    recorded.calls.push(path);
    if(path==="/api/session") {
      if(req.method()==="DELETE"){recorded.guest=true;return send({ok:true});}
      if(req.method()==="POST") recorded.guest=false;
      return recorded.guest?send({},401):send({kind:"google",accountId:account,context,admin,feedOwner:recorded.feedOwner??admin,email:"investor@example.test",expiresAt:Date.now()+3600000});
    }
    expect(req.headers()["x-portfolio-context"]).toBe(context);
    expect(req.headers()["x-portfolio-client"]).toBe("1");
    const body=req.postDataJSON();
    if(req.method()==="PUT") recorded.writes.push({path,resource,body});
    if(path==="/api/users") {
      if(req.method()==="DELETE"){
        recorded.adminAction=body;
        recorded.revoked=body.action==="revoke";
        return send({ok:true});
      }
      return send({users:[{email:"demo@example.test",role:recorded.revoked?"revoked":"invited"}]});
    }
    if(resource==="preferences") return send({preferences:{...PREFERENCE_DEFAULTS,...recorded.prefs},revision:null});
    if(resource==="backup") return send({revision:"v1",backup:{schemaVersion:1,accountId:account,exportedAt:new Date().toISOString(),records:{holdings:{holdings},transactions:{transactions}}}});
    if(resource==="planning") {
      if(req.method()==="PUT") recorded.plan=body.plan;
      return send({revision:recorded.plan?"saved":null,plan:recorded.plan||{annualGoalCents:null,months:{}}});
    }
    if(resource==="fx")return send({rates:{}});
    if(resource==="alerts-read")return send({readIds:[]});
    if(path==="/api/holdings") {
      if(recorded.offline)return route.abort();
      if(recorded.refused)return send({},403);
      if(req.method()==="PUT"){
        if(recorded.conflict)return send({},409);
        recorded.holdings=body.holdings;
        return send({ok:true,savedAt:new Date().toISOString()});
      }
      return send({exists:!!holdings.length,holdings,savedAt:holdings.length?"2026-05-15T12:00:00Z":null});
    }
    if(path==="/api/transactions" && recorded.incomplete) return send({transactions:[]});
    if(path==="/api/transactions" && recorded.ledgerFailure) return send(recorded.ledgerFailure,503);
    if(path==="/api/transactions") return send({transactions,bondIncome:recorded.bondIncome||[],splitEvents:[],savedAt:null,historyAvailable:true});
    if(path==="/api/price") return send({price:15,rate:5,ticker:"AAA",quotes:{AAA:{price:15}}});
    if(path==="/api/index-quote") return send({price:500});
    if(path==="/api/contributions-history") return send({history:recorded.history||{},planRevision:"rev"});
    if(path==="/api/fidelity-pending")return send({transactions:[],bondIncome:[],unmapped:[],balanceCandidates:[],...recorded.queue});
    if(path==="/api/perf-history")return send({dates:[],portfolio:[],spy:[],composition:[],...recorded.performance});
    if(path==="/api/dividends" && recorded.dividends) return send(recorded.dividends);
    return send({events:[],splits:[],meta:{previousMonthCoverage:{complete:true,pending:[]}}});
  });
  return recorded;
}
export const button=(page,name)=>page.getByRole("button",{name,exact:true}).filter({visible:true}).first();
export async function openApp(page,options) {
  const state=await mockApp(page,options);
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Holdings",exact:true})).toBeVisible();
  return state;
}

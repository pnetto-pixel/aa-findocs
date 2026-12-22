import {test} from "node:test";
import assert from "node:assert/strict";
import {computePerformance} from "../api/perf-history.js";
import {returnsWithIncome,maxDrawdown,monthlyReturns} from "../src/lib/analytics.js";
import {performanceCache} from "../src/lib/performanceCache.js";
import {portfolioDigest} from "../lib/portfolio-cache.js";
import {mergeStagedTrades} from "../lib/simplefin-map.js";
import {consolidateBalances} from "../lib/pending-record.js";
import {possibleMatch,providerKey,unrecorded,reconcileIncome} from "../lib/import-identity.js";
import {transactionSummary} from "../src/lib/transactionSummary.js";
import {annualIncome,monthlyClose} from "../src/lib/planning.js";
import {maturitySchedule,taxReview} from "../src/lib/planningReview.js";
import {isPlan} from "../lib/planning-schema.js";
import {computeMonthlyInvested,reconcileContributionCapacityHistory} from "../src/lib/contributionCapacity.js";
import {applySplitToTransactions} from "../src/lib/transactionsApi.js";
import {divCacheHash} from "../src/lib/dividendsCache.js";

const first="2026-01-05",second="2026-01-06",third="2026-01-07";
const trade={id:"t",ticker:"AAA",date:first,side:"buy",qty:1,price:100,currency:"USD",assetClass:"Stocks"};
const sell={...trade,id:"s",date:second,side:"sell",price:110};
const spyCandles={[first]:100,[second]:102,[third]:100};
const candles={AAA:{[first]:100,[second]:110,[third]:90},BBB:{[first]:100,[second]:100,[third]:100}};
const run=(transactions,todayDate=second,prices=candles)=>computePerformance({transactions,candles:prices,spyCandles,firstDate:first,todayDate});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,[actual,expected].join(" / "));
test("a full sale still earns its last daily return, including the final priced position",()=>{
  const two=run([trade,{...trade,ticker:"BBB"},sell]);
  assert.deepEqual(two.portfolio,[0,5]);
  near(monthlyReturns(two.dates,two.portfolio).table["2026"][1],5);
  const all=run([trade,{...sell,price:105}]);
  assert.deepEqual(all.dates,[first,second]);
  assert.deepEqual(all.portfolio,[0,10]);
  assert.deepEqual(all.portfolioUSD,[100,0]);
  assert.deepEqual(run([trade,sell,{...trade,date:third}],third).portfolio,[0,10,10]);
  const down=run([trade,{...sell,date:third}],third);
  near(maxDrawdown(down.dates,down.portfolio).ddPct,(90/110-1)*100);
  const split=applySplitToTransactions([trade,{...sell,qty:2}],{ticker:"AAA",date:second,numerator:2,denominator:1});
  assert.deepEqual(run(split,second,{AAA:{[first]:50,[second]:55}}).portfolio,[0,10]);
  assert.deepEqual(run([trade,sell],second,{AAA:{[first]:100}}).meta.coverage.carried,["AAA"]);
});
test("daily net income links on previous exposure across mid-period contributions",()=>{
  const rows=[{date:first,usd:100,dailyFactor:1},{date:second,usd:200,dailyFactor:1},{date:third,usd:220,dailyFactor:1.1}];
  const event={...trade,date:third};
  const result=returnsWithIncome(rows,[
    {...event,date:second,incomeType:"dividend",totalReceived:3},
    {...event,date:second,incomeType:"tax",totalReceived:-1},
    {...event,incomeType:"interest",totalReceived:4},
    {...event,incomeType:"dividend",totalReceived:99,estimated:true},
  ],[trade],third);
  assert.equal(result.netIncome,6);
  assert.deepEqual(result.series,[0,2,14.24]);
});
test("past BRL entries keep their dated cost and a pending rate preserves history",()=>{
  const br={...trade,price:570,currency:"BRL",assetClass:"BRA Stocks"};
  const month="2026-01";
  assert.equal(computeMonthlyInvested([br],{[first]:5,[second]:6},month),114);
  assert.equal(computeMonthlyInvested([{...br,effectiveFxRate:5}],{[first]:6},month),114);
  assert.equal(computeMonthlyInvested([br],{},month),null);
  const historic={[month]:{invested:114,planTotal:600}};
  assert.deepEqual(reconcileContributionCapacityHistory(historic,[br],{}),historic);
});
test("classification, market day, account and revision partition response caches",()=>{
  const real={...trade,assetClass:"Real Estate"};
  assert.notEqual(portfolioDigest([trade]),portfolioDigest([real]));
  const hash=(tx,accountId)=>divCacheHash({transactions:[tx],bondIncome:[],day:first,accountId});
  assert.notEqual(hash(trade,"a"),hash(real,"a"));
  assert.notEqual(hash(trade,"a"),hash(trade,"b"));
  const auth={};
  const initial=performanceCache(auth,"rev1",first);
  initial.set("x",1);
  assert.equal(performanceCache(auth,"rev1",first).get("x"),1);
  assert.equal(performanceCache(auth,"rev2",first).get("x"),undefined);
  assert.notEqual(performanceCache(auth,"rev2",first),performanceCache(auth,"rev2",second));
});
test("separate trades survive sync, replay, CSV review and multiple accounts",()=>{
  const one={...trade,simplefinId:"1",source:"simplefin",accountId:"A"};
  const two={...one,id:"b",price:101,simplefinId:"2"};
  const thirdAccount={...one,id:"c",accountId:"B"};
  const fresh=[one,two,thirdAccount];
  const stage=mergeStagedTrades([],fresh).transactions;
  assert.equal(stage.length,3);
  assert.equal(mergeStagedTrades(stage,fresh).transactions.length,3);
  assert.equal(unrecorded(fresh,[one]).length,2);
  assert.equal(possibleMatch(one,[two]),undefined);
  assert.equal(possibleMatch(one,[trade]),trade);
  assert.notEqual(providerKey(one),providerKey(thirdAccount));
  const balances=consolidateBalances([{accountId:"A",kind:"cash",proposed:1,asOf:first},
    {accountId:"A",kind:"cash",proposed:2,asOf:second},{accountId:"B",kind:"cash",proposed:3,asOf:first}]);
  assert.equal(balances.length,1);assert.equal(balances[0].proposed,5);
  assert.deepEqual(transactionSummary([trade,sell,{...trade,ticker:"BB",currency:"BRL"}]),{
    amounts:[["USD",-10],["BRL",100]],quantities:[["AAA",0],["BB",1]]});
});
test("monthly statement separates transfers, internal sales, withholding, interest and the unexplained gap",()=>{
  const entry={openingCents:1000000,closingCents:1100000,priceChangeCents:10000,fxChangeCents:3000,otherFeesCents:1000,review:null,
    flows:[{kind:"deposit",amountCents:80000,date:first,note:""},{kind:"transfer",amountCents:30000,date:second,note:""}]};
  const bondIncome=[{kind:"dividend",amount:50,date:first},{kind:"tax",amount:10,date:first},{kind:"interest",amount:20,date:second},{kind:"principal",amount:1000,date:second}];
  const options={today:"2026-02-01",month:"2026-01",entry,transactions:[trade,sell],bondIncome};
  const close=monthlyClose(options);
  assert.deepEqual([close.external,close.internal,close.net,close.calculated,close.gap],[80000,30000,6000,1098000,2000]);
  assert.equal(close.canReview,false);
  const resolved={...entry,closingCents:1098000,review:close.evidence};
  assert.equal(monthlyClose({...options,entry:resolved}).verified,true);
  assert.equal(monthlyClose({...options,entry:resolved,bondIncome:[]}).verified,false);
  const plan={annualGoalCents:12000,months:{"2026-01":resolved}};
  assert.equal(isPlan(plan),true);
  const annual=annualIncome(plan,bondIncome,options.today);
  assert.deepEqual([annual.verified,annual.recorded,annual.coverage],[1,1,0.5]);
  assert.equal(annualIncome({...plan,annualGoalCents:null},bondIncome,options.today).coverage,null);
});
test("maturities exclude redemptions, missing dates stay visible and tax flags keep account scope",()=>{
  const bond={...trade,assetClass:"Bank Bonds",price:995,qty:2,maturityDate:"2026-01-30",shortName:"Issuer"};
  const schedule=maturitySchedule([bond,{...bond,side:"sell",qty:1,id:"r"},{...bond,ticker:"BBB",id:"u",maturityDate:null}],third);
  assert.equal(schedule.rows.length,2);
  assert.equal(schedule.rows[1].maturity,null);
  assert.deepEqual(schedule.horizons.map(h=>h.principal),[100000,100000,100000]);
  const review=taxReview([{...trade,accountId:"a"},sell],third);
  assert.equal(review.accounts.length,2);
  assert.equal(review.issues[0].ticker,"AAA");
});

test("income uses legacy IDs once, and keeps distinct scoped payments and ambiguous rows",()=>{
  const old={date:first,ticker:"AAA",amount:10,kind:"dividend",simplefinId:"p",id:"original"};
  const scoped={...old,id:"new",accountId:"A"};
  const different={...scoped,id:"second",simplefinId:"q"};
  const otherAccount={...scoped,id:"other",accountId:"B"};
  assert.deepEqual(reconcileIncome([scoped],[old],[scoped,different]),{rows:[different],added:1});
  assert.deepEqual(reconcileIncome([old],[],[scoped]),{rows:[scoped],added:0});
  assert.deepEqual(reconcileIncome([otherAccount],[scoped]),{rows:[otherAccount],added:0});
  assert.deepEqual(reconcileIncome([],[old],[scoped,otherAccount]).rows,[scoped,otherAccount]);
  assert.equal(possibleMatch(scoped,[old]),old);
  assert.equal(possibleMatch(otherAccount,[scoped]),undefined);
  const manual={date:first,ticker:"aaa",amount:10,kind:"dividend"};
  assert.deepEqual(reconcileIncome([scoped],[manual]).rows,[]);
  assert.deepEqual(reconcileIncome([scoped,different],[manual]).rows,[scoped,different]);
  for(const change of [{amount:11},{currency:"BRL"},{kind:"tax"},{date:second},{accountId:"B"}]){
    assert.deepEqual(reconcileIncome([scoped],[{...manual,...change}]).rows,[scoped]);
  }
});

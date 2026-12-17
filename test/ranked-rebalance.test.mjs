import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture, largeFixture } from "./fixtures/rebalance.mjs";
import { exDellAllocation } from "../src/lib/holdingsAllocation.js";
import { suggestContributionPurchases as ranked } from "../src/lib/rankedRebalance.js";
import { suggestContributionPurchases as previous } from "../src/lib/dynamicRebalance.js";

function run(data, options = {}) {
  const { fundingSource, ...settings } = data.settings;
  return ranked(exDellAllocation(data.holdings), { ...settings, ...options });
}
const buys = plan => Object.fromEntries(plan.orders.map(o => [o.holding.ticker, o.deltaDollars]));

test("sizes each order before visiting the next asset", () => {
  const data = fixture({ budget: 4500, D: 500000, assets: [
    ["A","Stocks",4000,250], ["B","Stocks",1200,200], ["C","Stocks",1200,200],
  ] });
  const plan = run(data);
  assert.deepEqual(buys(plan), { A:2000, B:2000, C:400 });
  assert.deepEqual(plan, run({ ...data, holdings:[...data.holdings].reverse() }));
});

test("fallback uses starting delta; expensive shares and exclusions stay blocked", () => {
  const data = fixture({ budget: 2300, D: 500000, assets: [
    ["A","Stocks",4000,100], ["B","Stocks",0,250], ["C","Stocks",-10,100],
    ["HI","Stocks",3000,2100], ["EX","Stocks",2000,50,true],
  ] });
  assert.deepEqual(buys(run(data)), { A:2000, B:250 });
  assert.deepEqual(buys(run(data, { warnings:{B:true} })), { A:2000, C:300 });
  assert.equal(run(data, { excludeClasses:["Stocks"] }).spent, 0);
});

test("fixed-income minimum and denominations and duplicate ticker cap", () => {
  const data = fixture({ budget: 5100, D: 500000, assets: [
    ["A","Stocks",3000,500], ["A","Stocks",3000,500], ["F","Bank Bonds",3000,null],
  ] });
  Object.assign(data.holdings[1], {id:"second"});
  Object.assign(data.holdings[2], {purchaseMinimumUSD:700, purchaseIncrementUSD:300});
  assert.deepEqual(buys(run(data)), { A:2000, F:1800 });
  assert.equal(run(data).orders.length, 2);
});

test("compare identical synthetic contribution portfolios with v1.30.6", () => {
  for (const size of [40,60]) {
    const data = largeFixture({size,D:400000,dell:150000,budget:size===40?5000:10000});
    const {fundingSource,...settings} = data.settings;
    const allocation = exDellAllocation(data.holdings);
    const before = previous(allocation,settings), after = run(data);
    for (const [label,plan] of [["previous",before],["ranked",after]]) {
      const over = plan.orders.filter(o=>o.projectedWeight>o.targetWeight);
      console.log(size,label,plan.spent,plan.orders.length,"above target:",over.map(o=>o.holding.ticker).join(",") || "none");
    }
    assert.ok(after.spent > 0 && after.spent <= settings.budgetCents);
    assert.ok(after.orders.every(o=>o.deltaDollars<=2000));
  }
});

test("concentration comparison with a $6,460.68 budget and synthetic gaps", () => {
  const data = fixture({ D:450000, budget:6460.68, assets:[
    ["MSFT","Stocks",500,477.05], ["BLK","Stocks",370,1170.47], ["JNJ","Stocks",330,267.45],
    ["KO","Stocks",315,94.44], ["GOOGL","Stocks",106,291.61], ["VTV","Stocks",96,225.46],
    ["COST","Stocks",-5,1088.62], ["IJS","Stocks",-40,130.2], ["X","Stocks",4500,50,true],
  ] });
  const { fundingSource, ...settings } = data.settings;
  const before = previous(exDellAllocation(data.holdings),settings);
  const after = run(data);
  assert.equal(before.spent,623520);
  assert.equal(after.spent,636742);
  assert.equal(buys(before).KO,2833.2);
  assert.equal(buys(after).KO,1416.60);
  assert.equal(after.orders.length, 4);
  assert.equal(after.orders[0].holding.ticker, "MSFT");
  assert.deepEqual(after.orders.map(o=>o.holding.ticker), ["MSFT","BLK","JNJ","KO"]);
});

test("$10K buys four underweights then the smallest positive delta at $2K apiece", () => {
  const holdings = ["A","B","C","D","E","F"].map((ticker,i) => ({
    ticker, id:ticker, assetClass:"Stocks", price:100,
    qty:[150,150,150,150,190,210][i], target:[16,16,16,16,18,18][i],
  }));
  const plan = ranked(exDellAllocation(holdings), { budgetCents:1_000_000 });
  assert.deepEqual(plan.orders.map(o=>[o.holding.ticker,o.deltaShares]), [
    ["A",20], ["B",20], ["C",20], ["D",20], ["E",20],
  ]);
  assert.equal(plan.spent,1_000_000);
});

test("the ranking uses the current Ex-DELL AA including Cash, independent of the contribution", () => {
  const holdings = [
    {ticker:"A", price:100, qty:400, target:45, assetClass:"Stocks"},
    {ticker:"B", price:100, qty:20, target:5, assetClass:"Stocks"},
    {ticker:"CASH", type:"manual", manualMode:"value", manualValue:58000, target:50, assetClass:"Cash"},
  ];
  // AA gaps: A -5pp, B -3pp. Dropping Cash would reverse their order.
  const plan = ranked(exDellAllocation(holdings), {budgetCents:200000});
  assert.deepEqual(buys(plan), {A:2000});
});

test("budget-limited NVO order ends the queue, including at the exact 15-share boundary", () => {
  const holdings = [
    ["NFLX", 59.60], ["ACN", 220.90], ["GOOGL", 266], ["NVO", 39.61], ["ITUB", 6.53],
  ].map(([ticker, price], i) => ({ id: ticker, ticker, type: "auto", assetClass: "Stocks", qty: 0, price, target: 10 - i }));
  holdings.push({ id: "bond", type: "manual", manualMode: "value", manualValue: 500, assetClass: "Bank Bonds", target: 1 });
  const allocation = exDellAllocation(holdings);
  for (const [budgetCents, monthRemainingCents, qty] of [[640640, undefined, 14], [640640, 640640, 15], [641105, 641105, 15]]) {
    const plan = ranked(allocation, { budgetCents, monthRemainingCents });
    assert.deepEqual(plan.orders.map(o => [o.holding.ticker, o.deltaShares]), [
      ["NFLX", 33], ["ACN", 9], ["GOOGL", 7], ["NVO", qty],
    ]);
    assert.equal(plan.spent, 581690 + qty * 3961);
    assert.ok(plan.spent <= (monthRemainingCents == null ? budgetCents : monthRemainingCents + 15000));
  }
});

test("Bank Bonds honor the $1,000 floor, higher instrument minimum and increments", () => {
  const bond = { id: "bond", type: "manual", manualMode: "value", manualValue: 100, assetClass: "Bank Bonds", target: 100 };
  const spent = (budgetCents, overrides = {}) =>
    ranked(exDellAllocation([{ ...bond, ...overrides }]), { budgetCents }).spent;
  assert.equal(spent(231), 0);
  assert.equal(spent(99999, { purchaseMinimumUSD: 250 }), 0);
  assert.equal(spent(100000), 100000);
  assert.equal(spent(100001), 100001);
  assert.equal(spent(100000, { purchaseMinimumUSD: 1200 }), 0);
  assert.equal(spent(119999, { purchaseIncrementUSD: 300 }), 0);
  assert.equal(spent(120000, { purchaseIncrementUSD: 300 }), 120000);
});

test("final whole-share rounding uses remaining monthly capacity, inclusive to the cent", () => {
  const asset = { ticker: "A", qty: 1, price: 300, assetClass: "Stocks", target: 100 };
  const spend = (budgetCents, monthRemainingCents, price = 300) =>
    ranked(exDellAllocation([{ ...asset, price }]), { budgetCents, monthRemainingCents }).spent;
  assert.equal(spend(45000, 45000), 60000); // $150 over the remaining month
  assert.equal(spend(44999, 44999), 30000); // $150.01 over
  assert.equal(spend(44999, 45000), 60000); // first half still has monthly headroom
  assert.equal(spend(60000, 60000), 60000); // no additional share on exact fit
  assert.equal(spend(195000, 300000), 180000); // $2K ticker cap still binds
  assert.equal(spend(0, 60000), 0);
});

test("VTV rounds up to three shares when the basket exceeds the remaining month by $115.37", () => {
  const holdings = [["NFLX", 60.31], ["ACN", 212.88], ["NVO", 40.09], ["VTV", 217.07]]
    .map(([ticker, price], i) => ({ ticker, qty: 0, price, assetClass: "Stocks", target: 10 - i }));
  const plan = ranked(exDellAllocation(holdings), { budgetCents: 640640, monthRemainingCents: 640640 });
  assert.deepEqual(plan.orders.map(o => o.deltaShares), [33, 9, 49, 3]);
  assert.equal(plan.spent, 652177);
});

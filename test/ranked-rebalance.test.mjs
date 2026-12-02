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

test("reranks after purchases and enforces the cumulative cap", () => {
  const data = fixture({ budget: 4500, D: 500000, assets: [
    ["A","Stocks",4000,250], ["B","Stocks",1200,200], ["C","Stocks",1200,200],
  ] });
  const plan = run(data);
  assert.deepEqual(buys(plan), { A:2000, B:1200, C:1200 });
  assert.deepEqual(plan, run({ ...data, holdings:[...data.holdings].reverse() }));
});

test("overweight fallback ranks by delta after one whole share; expensive shares and exclusions stay blocked", () => {
  const data = fixture({ budget: 2300, D: 500000, assets: [
    ["A","Stocks",4000,100], ["B","Stocks",0,250], ["C","Stocks",-10,100],
    ["HI","Stocks",3000,2100], ["EX","Stocks",2000,50,true],
  ] });
  assert.deepEqual(buys(run(data)), { A:2000, C:300 });
  assert.deepEqual(buys(run(data, { warnings:{C:true} })), { A:2000, B:250 });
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
  assert.equal(after.spent,643542);
  assert.equal(buys(before).KO,2833.2);
  assert.equal(buys(after).KO,1038.84);
  assert.equal(after.orders[0].holding.ticker, "MSFT");
  const peak = plan => Math.max(...plan.orders.map(o => o.projectedWeight - o.targetWeight));
  assert.ok(peak(after) < peak(before));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { dayChange } from "../src/lib/holdingsAllocation.js";

const auto = (qty, price, previousClose) => ({ type: "auto", qty, price, previousClose });

test("day change adds dollars and uses the previous close as its base", () => {
  const result = dayChange([auto(10, 110, 100), auto(5, 40, 50)]);
  assert.equal(result.amount, 50);
  assert.equal(result.pct, 4);
});

test("equal gains and losses cancel out in both figures", () => {
  assert.deepEqual(dayChange([auto(1, 105, 100), auto(1, 95, 100)]), { amount: 0, pct: 0 });
});

test("cash, manual values and missing quotes do not count", () => {
  const skipped = [
    { type: "manual", qty: 1, price: 10, previousClose: 5, manualValue: 900 },
    auto(3, 10, null), auto(3, null, 10), auto(0, 10, 9), auto(3, 10, 0),
  ];
  assert.equal(dayChange(skipped), null);
  assert.deepEqual(dayChange([...skipped, auto(2, 11, 10)]), { amount: 2, pct: 10 });
});

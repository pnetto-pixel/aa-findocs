import assert from "node:assert/strict";
import { test } from "node:test";
import { previousMonthIncome, savedIncome, incomeChanged } from "../src/lib/contributionIncome.js";

test("January uses December ledger credits net of tax, including legacy interest", () => {
  const credit = (kind, amount, date = "2026-12-31") => ({ kind, amount, date });
  const entries = [credit("dividend", 99.95), credit("interest", 5), credit(undefined, 2),
    credit("tax", 1.23), credit("dividend", 70, "2027-01-01"), credit("other", 20)];
  assert.equal(previousMonthIncome(entries, "2027-01"), 105.72);
  assert.equal(previousMonthIncome([], "2027-01"), 0);
});

test("a notice requires a different total in cents and a known saved baseline", () => {
  assert.equal(incomeChanged(savedIncome(undefined), 20), false);
  assert.equal(incomeChanged(savedIncome({ dividends: 0, planComplete: false }), 20), false);
  assert.equal(incomeChanged(savedIncome({ dividends: 0, dividendAmountAvailable: true }), 20), true);
  assert.equal(incomeChanged(savedIncome({ dividends: 21.11 }), 21.1100001), false);
  assert.equal(incomeChanged(savedIncome({ dividends: 21.11 }), 0), true);
});

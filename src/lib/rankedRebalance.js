import { classKey, isValueHolding, tickerKey, withoutAllocationCash } from "./holdingsAllocation.js";

import { bankBondMinimumUSD } from "./rebalanceBudget.js";

export const MONTHLY_ROUNDING_CENTS = 15_000;
const MAX_ORDER_CENTS = 200_000;
const valueClasses = new Set(["bank bonds", "bra fixed income"]);
const ceilCents = amount => Math.ceil(Number(amount) * 100 - 1e-8);
const assetKey = row => row.ticker ? "ticker:" + row.ticker : "holding:" + row.id;

export function suggestContributionPurchases(allocation, settings) {
  const { budgetCents, monthRemainingCents, excludeTickers = [], excludeClasses = [], warnings = {} } = settings;
  if (!allocation.complete || !allocation.targetSum || !Number.isSafeInteger(budgetCents) || budgetCents < 0) return null;
  const monthlyCeiling = Number.isSafeInteger(monthRemainingCents) && monthRemainingCents >= budgetCents
    ? monthRemainingCents + MONTHLY_ROUNDING_CENTS : budgetCents;
  const excludedTickers = new Set(excludeTickers.map(tickerKey));
  const excludedClasses = new Set(excludeClasses.map(classKey));
  const assets = new Map();
  for (const row of allocation.rows) {
    if (row.cash) continue;
    const key = assetKey(row);
    const asset = assets.get(key) ?? { key, row: null, target: 0, value: 0 };
    asset.target += row.target;
    asset.value += row.value;
    if (!asset.row && row.target > 0 && !excludedClasses.has(row.classId) &&
        !excludedTickers.has(row.ticker) && !Object.hasOwn(warnings, row.ticker) &&
        (isValueHolding(row.holding) ? valueClasses.has(row.classId) : row.sharePrice > 0 && !valueClasses.has(row.classId))) {
      asset.row = row;
    }
    assets.set(key, asset);
  }

  // Use the same current weights and targets as the Ex-DELL allocation card.
  // Ranking is fixed before the first simulated purchase.
  const queue = [...assets.values()].filter(asset => asset.row).map(asset => ({
    ...asset, delta: (allocation.total > 0 ? asset.value / allocation.total : 0) - asset.target,
  })).sort((a, b) => a.delta - b.delta || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  let spent = 0;
  const orders = [];
  const invested = withoutAllocationCash(allocation);
  for (const { row, target, value } of queue) {
    const remaining = Math.min(MAX_ORDER_CENTS, budgetCents - spent);
    if (remaining <= 0) break;
    const valueOnly = isValueHolding(row.holding);
    const increment = Number(row.holding.purchaseIncrementUSD);
    const unit = valueOnly ? (increment > 0 ? ceilCents(increment) : 1) : ceilCents(row.sharePrice);
    if (!Number.isSafeInteger(unit) || unit <= 0) continue;
    let qty = Math.floor(remaining / unit);
    const nextLotCost = (qty + 1) * unit;
    if (!valueOnly && remaining % unit !== 0 && nextLotCost <= MAX_ORDER_CENTS &&
        spent + nextLotCost <= monthlyCeiling) qty++;

    const cost = qty * unit;
    const minimum = row.classId === "bank bonds" ? bankBondMinimumUSD(row.holding) : row.holding.purchaseMinimumUSD || 0;
    if (!qty || (valueOnly && cost < ceilCents(minimum))) continue;
    spent += cost;
    orders.push({ holding: row.holding, deltaShares: valueOnly ? null : qty, deltaDollars: cost / 100,
      targetWeight: target * allocation.targetSum / invested.targetSum, valueAfter: value + cost / 100 });
    // Finish at the first order that consumes the period budget or was trimmed by it.
    if (spent >= budgetCents || qty < Math.floor(MAX_ORDER_CENTS / unit)) break;
  }
  return { spent, orders: orders.map(({ valueAfter, ...order }) => ({
    ...order, projectedWeight: valueAfter / (invested.total + spent / 100),
  })) };
}

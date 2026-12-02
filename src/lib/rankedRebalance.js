import { buildDynamicModel, OPTIMIZER_RULES } from "./dynamicRebalance.js";

const CAP_CENTS = 200_000;
const MAX_STEPS = 250_000;
const EPS = OPTIMIZER_RULES.scoreTolerance;
const assetKey = row => row.ticker ? "ticker:" + row.ticker : "holding:" + row.id;

// All positions share the projected denominator, so ranking dollar gaps in
// cents is equivalent to ranking percentage-point gaps.
function rankedBasket(model) {
  const bought = new Map();
  const classSpent = new Map();
  const units = model.candidates.map(() => 0);
  let spent = 0;
  let steps = 0;
  while (spent < model.budget && steps < MAX_STEPS) {
    let best = null;
    let runnerUp = Infinity;
    for (const [i, h] of model.candidates.entries()) {
      const key = assetKey(h);
      const remaining = Math.min(model.budget - spent, CAP_CENTS - (bought.get(key) || 0),
        model.classLimit.get(h.classId) - (classSpent.get(h.classId) || 0));
      const max = Math.min(h.max - units[i], Math.floor(remaining / h.unit));
      const count = units[i] ? 1 : h.min;
      if (max < count) continue;
      const delta = units[i] * h.unit - h.gap;
      const rank = delta < -EPS ? delta : Math.max(0, delta) + count * h.unit;
      if (!best || rank < best.rank - EPS) {
        runnerUp = best?.rank ?? Infinity;
        best = { i, h, key, rank, delta, count, max };
      } else {
        runnerUp = Math.min(runnerUp, rank);
      }
    }
    if (!best) break;
    const { h, key, i } = best;
    // Batch identical winning increments up to the next rank/zero boundary.
    // At a tie buy a single lot so the deterministic ordering still applies.
    const boundary = best.delta < -EPS ? Math.min(0, runnerUp) : runnerUp;
    const stepsToTie = Math.floor((boundary - best.rank) / h.unit);
    const count = Math.min(best.max, Math.max(best.count, stepsToTie));
    const cost = count * h.unit;
    units[i] += count;
    spent += cost;
    bought.set(key, (bought.get(key) || 0) + cost);
    classSpent.set(h.classId, (classSpent.get(h.classId) || 0) + cost);
    steps++;
  }

  const byAsset = new Map();
  const after = model.denom - model.budget + spent;
  for (const [i, h] of model.candidates.entries()) {
    if (!units[i]) continue;
    const key = assetKey(h);
    const order = byAsset.get(key) || { holding: h.holding, deltaShares: h.isValue ? null : 0,
      deltaDollars: bought.get(key) / 100, targetWeight: 0, projectedWeight: bought.get(key) / after };
    if (!h.isValue) order.deltaShares += units[i];
    byAsset.set(key, order);
  }
  for (const row of model.rows) {
    const order = byAsset.get(assetKey(row));
    if (order) {
      order.targetWeight += row.target;
      order.projectedWeight += row.value * 100 / after;
    }
  }
  const classCapacity = new Map();
  for (const h of model.candidates) {
    const capacity = Math.floor(CAP_CENTS / h.unit) * h.unit;
    classCapacity.set(h.classId, Math.min(model.classLimit.get(h.classId),
      (classCapacity.get(h.classId) || 0) + Math.min(h.max * h.unit, capacity)));
  }
  const purchaseCeiling = Math.min(model.budget, [...classCapacity.values()].reduce((a, b) => a + b, 0));
  // Map insertion order preserves the first selection of each ticker.
  const orders = [...bought.keys()].map(key => byAsset.get(key));
  return { orders, spent, purchaseCeiling, limited: steps === MAX_STEPS };
}

export function suggestContributionPurchases(allocation, settings) {
  let best;
  let purchaseCeiling = 0;
  for (let level = 0; level <= OPTIMIZER_RULES.adaptiveLevels; level++) {
    const model = buildDynamicModel(allocation, settings, level, true);
    if (!model) return null;
    const plan = rankedBasket(model);
    purchaseCeiling = Math.max(purchaseCeiling, plan.purchaseCeiling);
    if (!best || plan.spent > best.spent) best = { ...plan, relaxationLevel: level };
    if (best.spent >= model.budget * (1 - OPTIMIZER_RULES.residualFraction)) break;
  }
  return { ...best, purchaseCeiling };
}

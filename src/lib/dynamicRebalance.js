import { classKey, isValueHolding, tickerKey, withoutAllocationCash } from "./holdingsAllocation.js";
import { dollarsToBudgetCents } from "./rebalanceBudget.js";

export const OPTIMIZER_RULES = Object.freeze({
  classWeight: 3, holdingWeight: 1, shortfallWeight: 0.5, shortfallBreaks: Object.freeze([1 / 3, 2 / 3]),
  residualWeight: 1, excessResidualWeight: 2, residualFraction: 0.05, orderPenaltyBp: 1,
  // Without a Cash tracking term, leaving a large balance must cost more than
  // the combined marginal class and holding penalties (3 + 1).
  contributionExcessResidualWeight: 4,
  holdingOvershootBp: 50, holdingOvershootBudgetFraction: 0.25,
  classOvershootBp: 25, classOvershootBudgetFraction: 0.15,
  adaptiveLevels: 4, adaptiveExtraBp: 50, adaptiveExtraBudgetFraction: 0.30,
  swapRounds: 4, swapEvaluations: 2000, swapBlockSizes: Object.freeze([1, 2, 3]),
  concentrationTrials: 4, concentrationBudgetTolerance: 0.005,
  refillOrders: 4, evaluationsPerPass: 6000, scoreTolerance: 1e-7,
});

const valueClasses = new Set(["bank bonds", "bra fixed income"]);
const eps = OPTIMIZER_RULES.scoreTolerance;
const ceilCents = value => Math.ceil(value * 100 - 1e-8);
const compareKey = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function projectFunding(total, cash, budgetCents, fundingSource, spentCents = 0) {
  const deposit = fundingSource === "new" ? budgetCents : 0;
  return { total: total + deposit / 100, cash: cash + (deposit - spentCents) / 100 };
}

// A pure model in cents. Score comparisons use the dollar-equivalent of basis
// points (one basis point is D/10,000 cents); order costs remain exact cents.
export function buildDynamicModel(allocation, settings, relaxationLevel = 0, allowPositiveDeltas = false) {
  const rules = OPTIMIZER_RULES;
  const { budgetCents: budget, fundingSource, cashAccountId, excludeTickers = [], excludeClasses = [], warnings = {} } = settings;
  if (!fundingSource) allocation = withoutAllocationCash(allocation);
  if (!allocation.complete || !allocation.targetSum || !Number.isSafeInteger(budget) || budget < 0) return null;
  if (fundingSource === "cash" && budget > 0) {
    const accounts = allocation.rows.filter(row => row.cash && isValueHolding(row.holding) &&
      (!row.holding.manualCurrency || row.holding.manualCurrency === "USD"));
    const account = accounts.find(row => row.id === cashAccountId) ?? (!cashAccountId && accounts.length === 1 ? accounts[0] : null);
    if (!account || budget > dollarsToBudgetCents(account.value)) return null;
  }
  const cash = allocation.rows.reduce((sum, h) => sum + (h.cash ? h.value : 0), 0);
  // With no funding scenario, aim for the invested allocation at full deployment.
  // Both the starting positions and target weights exclude Cash.
  const funding = fundingSource ? projectFunding(allocation.total, cash, budget, fundingSource)
    : { total: allocation.total + budget / 100 };
  if (!(funding.total > 0) || !Number.isFinite(funding.total)) return null;
  const denom = funding.total * 100;
  const bp = denom / 10000;
  const extraAllowance = fundingSource ? 0 : Math.min(rules.adaptiveExtraBp * bp,
    rules.adaptiveExtraBudgetFraction * budget) * relaxationLevel / rules.adaptiveLevels;
  const groups = new Map();
  const cashGroup = fundingSource ? { key: "cash", label: "Cash", gap: -(funding.cash - cash) * 100 } : null;
  if (cashGroup) groups.set("cash", cashGroup);
  const skipTickers = new Set(excludeTickers.map(tickerKey));
  const skipClasses = new Set(excludeClasses.map(classKey));
  const rows = [...allocation.rows].sort((a, b) => compareKey(a.ticker, b.ticker) || compareKey(a.id, b.id)).map(row => {
    const gap = row.target * denom - row.value * 100;
    if (!groups.has(row.classId)) groups.set(row.classId, { key: row.classId, label: row.assetClass, gap: 0 });
    groups.get(row.classId).gap += gap;
    return { ...row, gap };
  });
  const classes = [...groups.values()].sort((a, b) => compareKey(a.key, b.key));
  const classLimit = new Map(classes.map(c => [c.key, Math.floor((allowPositiveDeltas ? c.gap : Math.max(0, c.gap)) +
    Math.min(rules.classOvershootBp * bp, rules.classOvershootBudgetFraction * budget) + extraAllowance + eps)]));
  const candidates = [];
  for (let i = 0; i < rows.length; i++) {
    const h = rows[i];
    if (h.cash || h.fxMissing || (!allowPositiveDeltas && h.gap <= eps) || h.target <= 0 || skipTickers.has(h.ticker) ||
        skipClasses.has(h.classId) || Object.hasOwn(warnings, h.ticker)) continue;
    const isValue = isValueHolding(h.holding);
    if (isValue ? !valueClasses.has(h.classId) : !h.sharePrice || valueClasses.has(h.classId)) continue;
    const denomination = Number(h.holding.purchaseIncrementUSD);
    const minAmount = Number(h.holding.purchaseMinimumUSD);
    const unit = isValue ? (denomination > 0 ? ceilCents(denomination) : 1) : ceilCents(h.sharePrice);
    if (!Number.isSafeInteger(unit) || unit <= 0) continue;
    const min = isValue && minAmount > 0 ? Math.max(1, Math.ceil(ceilCents(minAmount) / unit)) : 1;
    const over = isValue ? 0 : Math.min(rules.holdingOvershootBp * bp, rules.holdingOvershootBudgetFraction * budget) + extraAllowance;
    const max = Math.floor((Math.min(h.gap + over, classLimit.get(h.classId), budget) + eps) / unit);
    if (Number.isSafeInteger(min) && max >= min) candidates.push({ ...h, row: i, isValue, unit, min, max });
  }
  const startClass = classes.reduce((s, g) => s + Math.abs(g.gap), 0);
  const startHolding = rows.reduce((s, h) => s + (h.cash ? 0 : Math.abs(h.gap)), 0);
  const byClass = new Map(classes.map(g => [g.key, g.gap]));
  const holdingWeight = rules.holdingWeight;
  const classWeight = rules.classWeight;
  const baseTracking = classWeight * startClass + holdingWeight * startHolding;
  const shortfall = (h, spend) => rules.shortfallBreaks.reduce((sum, part) =>
    sum + rules.shortfallWeight * Math.max(0, h.gap * (1 - part) - spend), 0);
  const excessWeight = fundingSource ? rules.excessResidualWeight : rules.contributionExcessResidualWeight;
  const residual = amount => rules.residualWeight * amount +
    excessWeight * Math.max(0, amount - rules.residualFraction * budget);
  const startShortfall = candidates.reduce((sum, h) => sum + shortfall(h, 0), 0);
  const start = { score: baseTracking + startShortfall + residual(budget), tracking: baseTracking,
    classError: startClass, holdingError: startHolding, orders: 0, spent: 0 };
  const calculations = { rows, classes, candidates, budget, denom, bp, funding, cashGroup, classLimit, byClass,
    start, baseTracking, holdingWeight, classWeight, shortfall, residual };
  return calculations;
}

function changes(model, current, c, oldSpend, extra, priorClassSpend) {
  const gap = model.byClass.get(c.classId) - priorClassSpend;
  let classDelta = Math.abs(gap - extra) - Math.abs(gap);
  if (model.cashGroup) {
    const cg = model.cashGroup.gap + current.spent;
    classDelta += Math.abs(cg + extra) - Math.abs(cg);
  }
  const holdingDelta = Math.abs(c.gap - oldSpend - extra) - Math.abs(c.gap - oldSpend);
  const trackDelta = classDelta * model.classWeight + holdingDelta * model.holdingWeight;
  const orderDelta = oldSpend ? 0 : 1;
  const spent = current.spent + extra;
  return {
    tracking: current.tracking + trackDelta,
    classError: current.classError + classDelta,
    holdingError: current.holdingError + holdingDelta,
    orders: current.orders + orderDelta,
    spent,
    score: current.score + trackDelta + model.shortfall(c, oldSpend + extra) - model.shortfall(c, oldSpend) +
      model.residual(model.budget - spent) - model.residual(model.budget - current.spent) +
      orderDelta * OPTIMIZER_RULES.orderPenaltyBp * model.bp,
  };
}

function compareBaskets(a, b) {
  for (const x of [a.score - b.score, a.classError - b.classError, a.holdingError - b.holdingError,
    b.spent - a.spent, a.orders - b.orders]) if (Math.abs(x) > eps) return Math.sign(x);
  return 0;
}

// Include both integer neighbors of every kink. Between kinks the score and
// the average benefit per dollar are monotone or flat, so whole-share blocks
// can open an order even when its first share alone cannot pay the order cost.
function moveSizes(model, h, oldUnits, state, classSpent) {
  const { unit } = h;
  const upper = Math.min(h.max - oldUnits, Math.floor((model.budget - state.spent) / unit),
    Math.floor((model.classLimit.get(h.classId) - classSpent) / unit));
  const lower = oldUnits ? 1 : h.min;
  if (upper < lower) return [];
  const old = oldUnits * unit;
  const sizes = new Set([lower, upper]);
  const points = [
    h.gap - old, model.byClass.get(h.classId) - classSpent,
    (1 - OPTIMIZER_RULES.residualFraction) * model.budget - state.spent,
    ...OPTIMIZER_RULES.shortfallBreaks.map(part => (1 - part) * h.gap - old),
  ];
  if (model.cashGroup) points.push(-model.cashGroup.gap - state.spent);
  for (const point of points) {
    const n = Math.floor(point / unit);
    if (n >= lower && n <= upper) sizes.add(n);
    if (n + 1 >= lower && n + 1 <= upper) sizes.add(n + 1);
  }
  return [...sizes].sort((a, b) => a - b);
}

function pass(model, seed, excludeIndex = -1) {
  const units = seed ? [...seed] : model.candidates.map(() => 0);
  const classSpent = new Map();
  let state = model.start;
  let evaluations = 0;
  for (let i = 0; i < units.length; i++) {
    if (!units[i]) continue;
    const h = model.candidates[i];
    const delta = units[i] * h.unit;
    const prior = classSpent.get(h.classId) || 0;
    state = changes(model, state, h, 0, delta, prior);
    classSpent.set(h.classId, prior + delta);
  }
  const limit = OPTIMIZER_RULES.evaluationsPerPass;
  while (evaluations < limit) {
    let best = null;
    for (let i = 0; i < units.length && evaluations < limit; i++) {
      if (i === excludeIndex) continue;
      const h = model.candidates[i];
      const prior = classSpent.get(h.classId) || 0;
      const sizes = moveSizes(model, h, units[i], state, prior);
      const evaluate = n => {
        evaluations++;
        return changes(model, state, h, units[i] * h.unit, n * h.unit, prior);
      };
      // The baseline guard can cut a linear segment before its endpoint.
      if (sizes.length && evaluations < limit) {
        let hi = sizes.at(-1);
        const endpoint = evaluate(hi);
        if (endpoint.tracking > model.baseTracking + eps && state.tracking <= model.baseTracking + eps) {
          let lo = 0;
          while (hi - lo > 1 && evaluations < limit) {
            const mid = Math.floor((hi + lo) / 2);
            if (evaluate(mid).tracking <= model.baseTracking + eps) lo = mid;
            else hi = mid;
          }
          if (lo >= (units[i] ? 1 : h.min) && !sizes.includes(lo)) sizes.push(lo);
        }
      }
      for (const n of sizes) {
        if (evaluations >= limit) break;
        const delta = n * h.unit;
        const next = evaluate(n);
        const gain = state.score - next.score;
        if (next.tracking > Math.max(model.baseTracking, state.tracking) + eps || gain <= eps) continue;
        const rate = gain / delta;
        if (!best || rate > best.rate + eps ||
            (Math.abs(rate - best.rate) <= eps && compareBaskets(next, best.next) < 0)) {
          best = { i, n, delta, rate, next, classId: h.classId };
        }
      }
    }
    if (!best) break;
    units[best.i] += best.n;
    classSpent.set(best.classId, (classSpent.get(best.classId) || 0) + best.delta);
    state = best.next;
  }
  return { ...state, units, evaluations, limited: evaluations === limit };
}

// Also used by the exact enumeration oracle for tiny synthetic portfolios.
export function evaluateDynamicBasket(model, units) {
  if (units.length !== model.candidates.length) return null;
  let current = model.start;
  const classSpent = new Map();
  for (let i = 0; i < units.length; i++) {
    const n = units[i];
    if (n === 0) continue;
    const h = model.candidates[i];
    const cost = n * h.unit;
    const prior = classSpent.get(h.classId) || 0;
    if (!Number.isInteger(n) || n < h.min || n > h.max || cost > model.budget - current.spent ||
        prior + cost > model.classLimit.get(h.classId)) return null;
    current = changes(model, current, h, 0, cost, prior);
    classSpent.set(h.classId, prior + cost);
  }
  return current.tracking <= model.baseTracking + eps ? current : null;
}

export function optimizeDynamic(model, { refill = true } = {}) {
  const first = pass(model);
  let winner = first;
  let evaluations = first.evaluations;
  let limited = first.limited;
  const biggest = first.units.map((n, i) => [i, n * model.candidates[i].unit])
    .filter(([, spent]) => spent > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  if (refill) for (const [i] of biggest.slice(0, OPTIMIZER_RULES.refillOrders)) {
    const seed = [...first.units];
    seed[i] = 0;
    const alternative = pass(model, seed, i);
    evaluations += alternative.evaluations;
    limited ||= alternative.limited;
    const valid = evaluateDynamicBasket(model, alternative.units);
    if (valid && compareBaskets(valid, winner) < 0) winner = { ...alternative, ...valid };
  }
  const orders = basketOrders(model, winner);
  // An upper bound, not a promise that a whole-share basket exists.
  const capacityByClass = new Map();
  for (const h of model.candidates) {
    const capacity = (capacityByClass.get(h.classId) || 0) + h.max * h.unit;
    capacityByClass.set(h.classId, Math.min(model.classLimit.get(h.classId), capacity));
  }
  const purchaseCeiling = Math.min(model.budget, [...capacityByClass.values()].reduce((sum, n) => sum + n, 0));
  return { ...winner, orders, purchaseCeiling, evaluations, limited };
}

function basketOrders(model, winner) {
  const orders = [];
  for (let i = 0; i < winner.units.length; i++) {
    const qty = winner.units[i];
    if (!qty) continue;
    const h = model.candidates[i];
    const cost = qty * h.unit;
    const order = { holding: h.holding, deltaShares: h.isValue ? null : qty, deltaDollars: cost / 100 };
    if (!model.cashGroup) {
      const investedAfter = model.denom - model.budget + winner.spent;
      order.projectedWeight = (h.value * 100 + cost) / investedAfter;
      order.targetWeight = h.target;
    }
    orders.push(order);
  }
  return orders;
}

// Use actual deployment as the denominator for both the class guard and
// squared holding gaps. Squaring makes a dollar moved toward a larger gap
// more valuable even when total absolute error ties.
function projectedErrors(model, units, spent) {
  const total = model.denom - model.budget + spent;
  const classGaps = new Map();
  const costs = new Map();
  model.candidates.forEach((h, i) => costs.set(h.row, units[i] * h.unit));
  let squared = 0;
  let peak = 0;
  for (const [i, row] of model.rows.entries()) {
    const gap = (row.value * 100 + (costs.get(i) || 0)) / total - row.target;
    const gapBp = 10000 * gap;
    squared += gapBp * gapBp;
    if (costs.get(i) > 0) peak = Math.max(peak, gapBp);
    classGaps.set(row.classId, (classGaps.get(row.classId) || 0) + gapBp);
  }
  return { squared, peak, classes: [...classGaps.values()].reduce((sum, gap) => sum + Math.abs(gap), 0) };
}

// Examine both integer neighbors of an equal-cost exchange. Starting the
// block on either side also covers several cheap shares for one dear share.
function exchangeSizes(donor, receiver, available) {
  const pairs = new Map();
  function add(remove, buy) {
    if (remove > 0 && remove <= available && buy > 0) pairs.set(remove + ":" + buy, [remove, buy]);
  }
  for (const n of OPTIMIZER_RULES.swapBlockSizes) {
    const buys = n * donor.unit / receiver.unit;
    add(n, Math.floor(buys));
    add(n, Math.ceil(buys));
    const removals = n * receiver.unit / donor.unit;
    add(Math.floor(removals), n);
    add(Math.ceil(removals), n);
  }
  return pairs.values();
}

function refineShareExchanges(model, initial) {
  const rules = OPTIMIZER_RULES;
  let plan = initial;
  let evaluations = 0;
  let errors = projectedErrors(model, plan.units, plan.spent);
  for (let round = 0; round < rules.swapRounds && evaluations < rules.swapEvaluations; round++) {
    let best = null;
    search: for (const [i, donor] of model.candidates.entries()) {
      if (!plan.units[i] || donor.isValue) continue;
      for (const [j, receiver] of model.candidates.entries()) {
        if (i === j || receiver.isValue || plan.units[j] >= receiver.max) continue;
        for (const [remove, buy] of exchangeSizes(donor, receiver, plan.units[i])) {
          if (evaluations >= rules.swapEvaluations) break search;
          evaluations++;
          const spent = plan.spent + buy * receiver.unit - remove * donor.unit;
          if (spent < initial.spent || spent > model.budget || plan.units[j] + buy > receiver.max) continue;
          const units = [...plan.units];
          units[i] -= remove;
          units[j] += buy;
          const state = evaluateDynamicBasket(model, units);
          if (!state) continue;
          const next = projectedErrors(model, units, spent);
          if (next.classes > errors.classes + eps || next.peak > errors.peak + eps || next.squared >= errors.squared - eps) continue;
          if (!best || next.squared < best.errors.squared - eps ||
              (Math.abs(next.squared - best.errors.squared) <= eps && compareBaskets(state, best.state) < 0)) {
            best = { units, state, errors: next };
          }
        }
      }
    }
    if (!best) break;
    plan = { ...plan, ...best.state, units: best.units };
    errors = best.errors;
  }
  return { ...plan, orders: basketOrders(model, plan), evaluations: evaluations + initial.evaluations,
    limited: initial.limited || evaluations === rules.swapEvaluations };
}

// Try the original limits first. Stop at the first tested allowance that
// reaches the utilization goal; if none does, retain the best feasible spend.
export function suggestContributionPurchases(allocation, settings) {
  const rules = OPTIMIZER_RULES;
  const target = Math.ceil(settings.budgetCents * (1 - rules.residualFraction) - eps);
  let best;
  let winningModel;
  let evaluations = 0;
  let limited = false;
  let purchaseCeiling = 0;
  for (let level = 0; level <= rules.adaptiveLevels; level++) {
    const model = buildDynamicModel(allocation, settings, level);
    if (!model) return null;
    const plan = optimizeDynamic(model);
    evaluations += plan.evaluations;
    limited ||= plan.limited;
    purchaseCeiling = Math.max(purchaseCeiling, plan.purchaseCeiling);
    if (!best || plan.spent > best.spent) {
      best = { ...plan, relaxationLevel: level };
      winningModel = model;
    }
    if (best.spent >= target) break;
  }
  // Linear tracking error gives the same cost to concentrated and distributed
  // overshoots. Re-run within tighter per-position limits at the winning level.
  const peak = winningModel.candidates.reduce((max, h, i) =>
    Math.max(max, best.units[i] * h.unit - h.gap), 0);
  if (peak > eps && winningModel.candidates.length > 1) {
    const tolerance = Math.floor(settings.budgetCents * rules.concentrationBudgetTolerance);
    const minimumSpend = Math.max(best.spent - tolerance, best.spent >= target ? target : 0);
    const projectedPeak = plan => Math.max(0, ...plan.orders.map(order => order.projectedWeight - order.targetWeight));
    const originalPeak = projectedPeak(best);
    for (let i = 0; i < rules.concentrationTrials; i++) {
      const cap = peak * i / rules.concentrationTrials;
      const candidates = winningModel.candidates.map(h => ({
        ...h, max: Math.min(h.max, Math.floor((h.gap + cap + eps) / h.unit)),
      }));
      const trial = optimizeDynamic({ ...winningModel, candidates });
      evaluations += trial.evaluations;
      limited ||= trial.limited;
      if (trial.spent < minimumSpend || trial.classError > best.classError + eps ||
          trial.holdingError > best.holdingError + eps || projectedPeak(trial) >= originalPeak - eps) continue;
      best = { ...trial, relaxationLevel: best.relaxationLevel };
      break;
    }
  }
  const selected = { ...best, evaluations, limited, purchaseCeiling };
  return selected.spent && winningModel.candidates.length > 1
    ? refineShareExchanges(winningModel, selected) : selected;
}

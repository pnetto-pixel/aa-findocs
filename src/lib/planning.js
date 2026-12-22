import { EMPTY_MONTH, MAX_CENTS, validDate } from '../../lib/planning-schema.js';
import { transactionRate } from './historicalFx.js';
import { currencyForAssetClass } from './parsing.js';
import { addCalendarDays } from './taxHarvest.js';

export function shiftMonth(month, delta) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}

// Reject fractional cents and scientific notation in the statement editor.
export function parseDollars(input, signed = false) {
  const value = input.trim();
  if (!/^-?(?:\d+|\d*\.\d{1,2})$/.test(value) || (!signed && value.startsWith('-'))) return null;
  const amount = Math.round(Number(value) * 100);
  return Number.isSafeInteger(amount) && Math.abs(amount) <= MAX_CENTS ? amount : null;
}

const monthOf = date => validDate(date) ? date.slice(0, 7) : null;
const validAmount = amount => (typeof amount === 'number' || typeof amount === 'string') &&
  Number.isFinite(Number(amount)) && Number(amount) > 0 && Number(amount) <= MAX_CENTS / 100;

function ledgerIncome(income, month, today) {
  const totals = { dividend: 0, interest: 0, tax: 0 };
  let count = 0, invalid = 0;
  for (const row of income || []) {
    // Legacy interest entries predate the kind field. Sales, projections
    // and principal repayments have no place in realized passive income.
    const kind = row?.kind || 'interest';
    if (!Object.hasOwn(totals, kind)) continue;
    const key = monthOf(row?.date);
    if (!key) { invalid++; continue; }
    if (key !== month || row.date > today) continue;
    if (!validAmount(row.amount) || (row.currency && row.currency !== 'USD')) { invalid++; continue; }
    totals[kind] += Math.round(Number(row.amount) * 100);
    count++;
  }
  return { ...totals, count, invalid, net: totals.dividend + totals.interest - totals.tax };
}

function matchesIncome(review, income) {
  return review?.dividend === income.dividend && review.interest === income.interest && review.tax === income.tax;
}

// Twelve *complete* calendar months. A ledger event alone does not prove that
// every account was imported. Verified zero-income months still count.
export function annualIncome(plan, income, today) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = shiftMonth(today.slice(0, 7), i - 12);
    const amounts = ledgerIncome(income, month, today);
    const verified = Array.isArray(income) && !amounts.invalid && matchesIncome(plan.months[month]?.review, amounts);
    return { month, ...amounts, verified };
  });
  const sum = key => Array.isArray(income) ? months.reduce((total, row) => total + row[key], 0) : null;
  const net = sum('net');
  return {
    months, net, dividend: sum('dividend'), interest: sum('interest'), tax: sum('tax'),
    recorded: months.filter(row => row.count).length,
    verified: months.filter(row => row.verified).length,
    coverage: net !== null && plan.annualGoalCents ? net / plan.annualGoalCents : null,
  };
}

export function balanceIssues(holdings, usdBrlRate, today) {
  const issues = [];
  const staleBefore = addCalendarDays(today, -7);
  for (const row of holdings || []) {
    const label = row.ticker || row.name || 'Holding';
    const manual = row.type === 'manual';
    const amount = manual && row.manualMode === 'value';
    if (amount && row.manualValue === 0 || !amount && row.qty === 0) continue;
    if (amount && !Number.isFinite(row.manualValue)) issues.push('Missing balance · ' + label);
    if (!amount && !validAmount(manual ? row.manualPrice : row.price)) issues.push('Missing price · ' + label);
    if ((row.manualCurrency === 'BRL' || row.originalCurrency === 'BRL' || row.assetClass === 'BRA Stocks') &&
        !validAmount(usdBrlRate)) issues.push('Missing USD/BRL rate · ' + label);
    const asOf = (row.simplefinSyncedAt || row.lastUpdated || '').slice(0, 10);
    if (!validDate(asOf) || asOf < staleBefore) issues.push('Check balance · ' + label + ' · ' + (asOf || 'undated'));
  }
  return issues;
}

function pendingIssues(pending, month, today) {
  if (pending === null) return ['Pending imports could not be checked.'];
  const result = [];
  for (const [key, label] of [['transactions', 'Trade'], ['bondIncome', 'Income'], ['unmapped', 'Unmatched entry']]) {
    for (const row of pending?.[key] || []) {
      const date = monthOf(row.date);
      if (date && (date !== month || row.date > today)) continue;
      result.push([label, row.ticker, date ? row.date : 'undated'].filter(Boolean).join(' · '));
    }
  }
  if (month === today.slice(0, 7) && pending?.balanceCandidates?.length) {
    result.push('Balances awaiting review · ' + pending.balanceCandidates.length);
  }
  return result;
}

export function monthlyClose({ month, entry = EMPTY_MONTH, today, transactions, bondIncome, rates,
  pending, holdings, usdBrlRate }) {
  const issues = pendingIssues(pending, month, today);
  const current = month === today.slice(0, 7);
  const quoteIssues = current ? balanceIssues(holdings, usdBrlRate, today) : [];
  issues.push(...quoteIssues);
  const income = ledgerIncome(bondIncome, month, today);
  let fees = 0, missingFees = !Array.isArray(transactions);
  if (missingFees) issues.push('Trade history unavailable.');
  if (!Array.isArray(bondIncome)) issues.push('Income history unavailable.');
  if (income.invalid) issues.push('Check dates, amounts and currency in the USD income ledger.');
  for (const tx of transactions || []) {
    if (tx?.fee == null || tx.fee === '' || Number(tx.fee) === 0) continue;
    const key = monthOf(tx.date);
    if (key && (key !== month || tx.date > today)) continue;
    const currency = tx.currency || currencyForAssetClass(tx.assetClass);
    const rate = transactionRate({ ...tx, currency }, rates);
    if (!key || !rate || !validAmount(tx.fee) || !['USD', 'BRL'].includes(currency)) {
      issues.push(['Check fee or exchange rate', tx.ticker, tx.date].filter(Boolean).join(' · '));
      missingFees = true;
    } else {
      fees += Math.round(Number(tx.fee) * 100 / rate);
    }
  }
  let external = 0, internal = 0;
  for (const flow of entry.flows) {
    if (flow.date > today) { issues.push('Future movement · ' + flow.date); continue; }
    if (flow.kind === 'deposit') external += flow.amountCents;
    if (flow.kind === 'withdrawal') external -= flow.amountCents;
    if (flow.kind === 'transfer') internal += flow.amountCents;
  }
  const { openingCents, closingCents, priceChangeCents, fxChangeCents, otherFeesCents, review } = entry;
  const missingInputs = [openingCents, priceChangeCents, fxChangeCents, otherFeesCents].some(v => v === null);
  if (missingInputs || closingCents === null) issues.push('Enter the statement figures, including any zero amounts.');
  const net = !Array.isArray(bondIncome) || income.invalid ? null : income.net;
  // Market and FX changes are observed independently. Never solve for a
  // residual here, even if a statement figure is the only missing input.
  const calculated = missingInputs || missingFees || net === null ? null :
    openingCents + external + net - fees - otherFeesCents + priceChangeCents + fxChangeCents;
  const gap = calculated === null || closingCents === null ? null : closingCents - calculated;
  if (gap) issues.push('Compare cash movements, income, fees and changes in value with your statements.');
  const evidence = { dividend: income.dividend, interest: income.interest, tax: income.tax, fees };
  const canReview = !current && gap === 0 && issues.length === 0;
  const verified = canReview && matchesIncome(review, income) && review.fees === fees;
  if (review && !verified) issues.push('The saved review no longer matches the available records.');
  return { issues, quoteIssues, external, internal, net, fees: missingFees ? null : fees,
    calculated, gap, canReview, verified, evidence };
}

// Shared by the editor, the planning route and backup validation. Amounts in
// this document are always integer USD cents, including signed statement moves.
export const EMPTY_PLAN = { annualGoalCents: null, months: {} };
export const EMPTY_MONTH = {
  openingCents: null, closingCents: null, priceChangeCents: null,
  fxChangeCents: null, otherFeesCents: null, flows: [], review: null,
};
export const MAX_CENTS = 1_000_000_000_000;
export const MAX_FLOWS = 500;
export const MAX_MONTHS = 240;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, keys) => object(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const cents = (value, min = 0) => Number.isSafeInteger(value) && value >= min && value <= MAX_CENTS;
export const validMonth = value => typeof value === 'string' && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(value);

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function validFlow(flow, month) {
  return shape(flow, ['date', 'kind', 'amountCents', 'note']) &&
    validDate(flow.date) && flow.date.slice(0, 7) === month &&
    ['deposit', 'withdrawal', 'transfer'].includes(flow.kind) &&
    cents(flow.amountCents, 1) && typeof flow.note === 'string' && flow.note.length <= 100 &&
    !/[\u0000-\u001f\u007f]/.test(flow.note);
}

function validEntry(entry, month) {
  if (!shape(entry, Object.keys(EMPTY_MONTH))) return false;
  const { openingCents, closingCents, priceChangeCents, fxChangeCents, otherFeesCents, flows, review } = entry;
  if (![openingCents, closingCents, otherFeesCents].every(v => v === null || cents(v)) ||
      ![priceChangeCents, fxChangeCents].every(v => v === null || cents(v, -MAX_CENTS)) ||
      !Array.isArray(flows) || flows.length > MAX_FLOWS || !flows.every(flow => validFlow(flow, month))) return false;
  // Capture the ledger inputs at review time so later changes invalidate it.
  return review === null || (
    [openingCents, closingCents, priceChangeCents, fxChangeCents, otherFeesCents].every(Number.isSafeInteger) &&
    shape(review, ['dividend', 'interest', 'tax', 'fees']) && Object.values(review).every(v => cents(v))
  );
}

export function isPlan(value) {
  return shape(value, ['annualGoalCents', 'months']) &&
    (value.annualGoalCents === null || cents(value.annualGoalCents, 1)) &&
    object(value.months) && Object.keys(value.months).length <= MAX_MONTHS &&
    Object.entries(value.months).every(([month, entry]) => validMonth(month) && validEntry(entry, month));
}

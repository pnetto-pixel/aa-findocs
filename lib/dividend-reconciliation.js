// Broker credits are authoritative and each one replaces a single estimated
// payment. A credit and a payment of the same ticker match within the calendar
// month at any amount, or across a month boundary within three days when the
// amounts are equal (weekend posting). The closest dates match first, so a
// second payment in the same month stays when the import covers only one.
// Payments posted on the same day count as one. Stored records never change.
const day = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value ? time / 86400000 : NaN;
};
const ticker = event => String(event.ticker || '').trim().toUpperCase();

function paymentsByDay(events, source) {
  const groups = new Map();
  events.forEach((e, index) => {
    if (e.source !== source || e.incomeType !== 'dividend' || !ticker(e) || !Number.isFinite(day(e.date)) ||
        !Number.isFinite(e.totalReceived) || e.totalReceived <= 0) return;
    const key = `${ticker(e)}|${e.date}`;
    const group = groups.get(key) || { key, ticker: ticker(e), date: e.date, cents: 0, indexes: [] };
    group.cents += Math.round(e.totalReceived * 100);
    group.indexes.push(index);
    groups.set(key, group);
  });
  return [...groups.values()];
}

export function reconcileDividendPayments(events) {
  const credits = paymentsByDay(events, 'fidelity');
  const estimates = paymentsByDay(events, 'api');
  const pairs = [];
  for (const estimate of estimates) {
    for (const credit of credits) {
      if (estimate.ticker !== credit.ticker) continue;
      const crossMonth = estimate.date.slice(0,7) !== credit.date.slice(0,7);
      const gap = Math.abs(day(estimate.date) - day(credit.date));
      const cents = Math.abs(estimate.cents - credit.cents);
      if (!crossMonth || (gap <= 3 && cents <= 1)) pairs.push({ estimate, credit, crossMonth, gap, cents });
    }
  }
  pairs.sort((a,b) => a.gap - b.gap || a.cents - b.cents || a.estimate.key.localeCompare(b.estimate.key) || a.credit.key.localeCompare(b.credit.key));
  const matched = new Set(), removed = new Set();
  let matchedCount = 0;
  const match = (estimate, credit) => {
    if (matched.has(estimate) || matched.has(credit)) return false;
    matched.add(estimate); matched.add(credit);
    for (const index of estimate.indexes) removed.add(index);
    return true;
  };
  for (const { estimate, credit, crossMonth } of pairs) {
    if (match(estimate, credit) && crossMonth) matchedCount++;
  }
  // In a month the import already covers, a leftover estimate next to an unused
  // credit is that credit with a different share count, not a second payment.
  const covered = new Set(credits.map(c => `${c.ticker}|${c.date.slice(0,7)}`));
  for (const estimate of estimates) {
    if (matched.has(estimate) || !covered.has(`${estimate.ticker}|${estimate.date.slice(0,7)}`)) continue;
    const credit = credits.find(c => c.ticker === estimate.ticker && !matched.has(c) && Math.abs(day(c.date) - day(estimate.date)) <= 7);
    if (credit) match(estimate, credit);
  }
  return { events: events.filter((_,index) => !removed.has(index)), matchedCount };
}

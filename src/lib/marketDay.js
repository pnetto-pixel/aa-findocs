const exchangeClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", hourCycle: "h23",
});

// Roll both at midnight and at the regular NY close, including DST.
export function marketDayKey(now = new Date()) {
  const parts = Object.fromEntries(exchangeClock.formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}-${Number(parts.hour) >= 16 ? "closed" : "open"}`;
}

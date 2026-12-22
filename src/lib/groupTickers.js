export function groupTickers(rows) {
  const latest = new Map();
  for (const { ticker, assetClass, date = "" } of rows) {
    if (!ticker) continue;
    const previous = latest.get(ticker);
    if (!previous || (assetClass && (!previous.assetClass || date >= previous.date))) {
      latest.set(ticker, { assetClass, date });
    }
  }
  const groups = new Map();
  for (const [ticker, { assetClass }] of latest) {
    const name = assetClass || "Uncategorized";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(ticker);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
    .map(([name, values]) => [name, values.sort((a, b) => a.localeCompare(b))]);
}

import { FilterOptions } from "./PortfolioFilters.jsx";
import { useState } from "react";
import InfoHelp from "./InfoHelp.jsx";

const dim = "#8a8f99";
const control = {
  background: "#191d24", border: "1px solid #222831", borderRadius: 4,
  color: "#ece8e0", padding: "7px 8px", minWidth: 0, maxWidth: "100%", fontSize: 13,
  colorScheme: "dark", boxSizing: "border-box",
};

export function PreferenceStatus({ settings }) {
  if (!settings.error && settings.phase !== "loading" && settings.phase !== "saving") return null;
  return <div role="status" style={{ fontSize: 12, color: dim, marginBottom: 8 }}>
    {settings.error || (settings.phase === "loading" ? "Loading settings…" : "Saving settings…")}
    {settings.phase === "unavailable" && <button type="button" onClick={settings.reload} style={{ ...control, marginLeft: 6 }}>Reload settings</button>}
  </div>;
}

export function PurchaseExclusions({ settings, options }) {
  const { preferences, save, phase } = settings;
  const [filter, setFilter] = useState("");
  const search = filter.trim().toLowerCase();
  const matches = value => value.toLowerCase().includes(search);
  const fullTickers = options.tickerGroups.flatMap(([, values]) => values);
  const groups = options.tickerGroups.map(([name, values]) => [
    name, matches(name) ? values : values.filter(matches),
  ]).filter(([, values]) => values.length);
  const classLabels = new Map(options.classes);
  const classes = [...classLabels.keys()].filter(id => matches(id) || matches(classLabels.get(id)));
  const excluded = [...fullTickers.filter(ticker => preferences.excludeTickers.includes(ticker)),
    ...options.classes.filter(([id]) => preferences.excludeClasses.includes(id)).map(([, label]) => label)];

  return <details className="exclusion-filter">
    <summary>Exclusions{excluded.length > 0 && " · " + excluded.length}</summary>
    <input type="search" className="filter-search" aria-label="Search exclusions" placeholder="Search tickers or classes"
      value={filter} onChange={event => setFilter(event.target.value)} />
    <div className="exclusion-options">
      <div className="filter-section-label">Ticker</div>
      <FilterOptions groups={groups} fullOptions={fullTickers} selected={new Set(preferences.excludeTickers)}
        onChange={next => save({ excludeTickers: [...next] })} emptyMeansAll={false} disabled={phase !== "ready"} />
      <div className="filter-section-label">Class</div>
      <FilterOptions options={classes} fullOptions={[...classLabels.keys()]} selected={new Set(preferences.excludeClasses)}
        onChange={next => save({ excludeClasses: [...next] })} optionLabel={id => classLabels.get(id)}
        emptyMeansAll={false} disabled={phase !== "ready"} />
    </div>
    <label><input type="checkbox" disabled={phase !== "ready"} checked={preferences.washProtection}
      onChange={event => save({ washProtection: event.target.checked })} /> Exclude active wash sale warnings</label>
    <InfoHelp title="Wash sale warnings">The warning uses recorded harvesting sales and covers the sale day through day 30. It cannot establish complete tax compliance.</InfoHelp>
  </details>;
}

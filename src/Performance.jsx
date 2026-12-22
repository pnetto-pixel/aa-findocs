import { apiFetch } from "./lib/apiClient.js";
import { useHistoricalFx } from "./lib/useHistoricalFx.js";
import { transactionRate } from "./lib/historicalFx.js";
import { marketDayKey } from "./lib/marketDay.js";
import { performanceCache } from "./lib/performanceCache.js";
import InfoHelp from "./InfoHelp.jsx";
// src/Performance.jsx — Performance view
// Lazy-loaded. Shows portfolio USD value by default; toggling "vs SPY"
// switches to a TWR % comparison chart.

import { useEffect, useState, useMemo, useRef, Fragment } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, TrendingUp, BarChart2, Filter, Layers, Activity, Calendar, Wallet, PiggyBank } from "lucide-react";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  ComposedChart,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  wealthFromTwr,
  dailyReturns,
  annualizedVolatility,
  cagr,
  sharpeRatio,
  betaVsBenchmark,
  underwaterSeries,
  maxDrawdown,
  monthlyReturns,
  investedSeries,
  portfolioWithIncomeSeries,
  returnsWithIncome,
  xirrFromTransactions,
} from "./lib/analytics.js";
import {
  computeBankBondsPrincipal,
  computeBankBondsValueAt,
  computeBankBondsMarketValue,
  listBankBondsTickers,
} from "./lib/bankBonds.js";
import { fetchDividendsCached } from "./lib/dividendsCache.js";
import { isDellExcluded, includesPerformanceTicker } from "./lib/performanceScope.js";

// Must match App.jsx's BANK_BONDS_ID - the id of the single aggregated "US
// Bank Bonds" manual holding. Duplicated (not imported) because App.jsx is
// the parent of this lazy-loaded view, not a shared lib module.
const BANK_BONDS_ID = "bank-bonds-aggregate";

const FONT_DISPLAY = "'Fraunces', Georgia, serif";
const FONT_MONO = "'JetBrains Mono', 'Geist Mono', monospace";

const T = {
  bg: "#0b0d10",
  card: "#13161b",
  cardElev: "#191d24",
  border: "#222831",
  borderSoft: "#1a1e25",
  text: "#ece8e0",
  textDim: "#abb2bd",
  textFaint: "#9097a3",
  gold: "#c9a961",
  green: "#7dd3a4",
  red: "#e88c8c",
  blue: "#60a5fa",
  orange: "#fb923c",
};

// Local (not UTC) "today" as YYYY-MM-DD — UTC rolls over hours before local
// midnight for negative-offset timezones (US Central, Brazil, etc), which was
// causing dividends to show as already-received a day early. Same helper/fix
// already applied in App.jsx (Alerts), Events.jsx, and Dividends.jsx.
function localTodayISO(d = new Date()) {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

async function loadTransactions(auth) {
  const res = await apiFetch("/api/transactions");
  if (res.status === 401) {
    const err = new Error("Unauthorized");
    err.code = 401;
    throw err;
  }
  if (!res.ok) {
    let msg = `Storage error ${res.status}`;
    try {
      const j = await res.json();
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  return {
    revision: data.revision ?? data.savedAt ?? null,
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    bondIncome: Array.isArray(data.bondIncome) ? data.bondIncome : [],
  };
}

async function postPerfHistory(auth, body) {
  const res = await apiFetch("/api/perf-history", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    const err = new Error("Unauthorized");
    err.code = 401;
    throw err;
  }
  if (!res.ok) {
    let msg = `Perf history error ${res.status}`;
    try { const j = await res.json(); if (j.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  return await res.json();
}

function fmt(n, decimals = 2) {
  if (n == null || isNaN(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(decimals)}%`;
}

function fmtUSD(n) {
  if (n == null || isNaN(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function fmtUSDAxis(n) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}

function fmtDateLabel(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

// Computes X-axis tick timestamps and formatter for a given period.
// Uses calendar boundaries (weeks / months / years) so ticks always land on
// natural dates and recharts' numeric time scale spaces them proportionally.
function computeXAxis(data, period) {
  if (!data.length) return { ticks: [], tickFormatter: () => "" };

  const firstTs = data[0].dateTs;
  const lastTs  = data[data.length - 1].dateTs;
  const first   = new Date(firstTs);
  const last    = new Date(lastTs);
  const ticks   = [];

  if (period === "1M") {
    // Weekly ticks aligned to the next Monday inside the range
    const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate()));
    const dow = d.getUTCDay(); // 0=Sun … 6=Sat
    d.setUTCDate(d.getUTCDate() + (dow === 1 ? 7 : (8 - dow) % 7 || 7));
    while (d.getTime() <= lastTs) {
      ticks.push(d.getTime());
      d.setUTCDate(d.getUTCDate() + 7);
    }
    return {
      ticks,
      tickFormatter: (ts) =>
        new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
    };
  }

  if (period === "5Y" || period === "MAX" || period === "All") {
    const spanYears = (lastTs - firstTs) / (365.25 * 86400000);
    const step = spanYears > 8 ? 2 : 1;
    for (let y = first.getUTCFullYear() + 1; y <= last.getUTCFullYear(); y++) {
      if ((y - first.getUTCFullYear() - 1) % step === 0) ticks.push(Date.UTC(y, 0, 1));
    }
    return {
      ticks,
      tickFormatter: (ts) => String(new Date(ts).getUTCFullYear()),
    };
  }

  // 6M, YTD, 1Y, 2Y — first-of-month ticks, thinned out as the span grows so
  // labels stay ~6-8 wide regardless of period (1Y: every other month, 2Y:
  // quarterly).
  const monthStep = period === "2Y" ? 3 : period === "1Y" ? 2 : 1;
  const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
  let count = 0;
  while (d.getTime() <= lastTs) {
    if (count % monthStep === 0) ticks.push(d.getTime());
    count++;
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return {
    ticks,
    tickFormatter: (ts) =>
      new Date(ts).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }),
  };
}

// Real bond interest payments only (from bondIncome) — no estimated accrual.
// Kept in sync with the real-payment logic in src/Dividends.jsx (no shared
// module between the two files, per project convention).
function buildBondEvents(bondIncome) {
  const events = [];

  for (const ev of bondIncome || []) {
    if (!ev || (ev.kind && ev.kind !== "interest")) continue;
    const t = (ev.ticker || "").toUpperCase();
    const amt = Number(ev.amount);
    if (!t || !ev.date || !isFinite(amt) || amt <= 0) continue;
    events.push({
      id: ev.id || `bond-real-${t}-${ev.date}`,
      date: ev.date,
      ticker: t,
      assetClass: "Bank Bonds",
      incomeType: "interest",
      totalReceived: amt,
      currency: "USD",
      source: "fidelity",
      amountPerShare: null,
      qtyHeld: null,
    });
  }

  return { events };
}

// computeBankBondsValueAt now lives in ./lib/bankBonds.js, shared with
// App.jsx's computeBankBondsPrincipal (imported at the top of this file) so
// Position Performance / Composition Evolution and the Holdings tab's
// aggregated "US Bank Bonds" holding read from a single source of truth.

function fmtPrice(n) {
  if (n == null || isNaN(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function fmtQty(n) {
  if (n == null || isNaN(n)) return "—";
  const r = Math.round(n * 10000) / 10000;
  if (Number.isInteger(r)) return String(r);
  return r.toFixed(4).replace(/\.?0+$/, "");
}

function kpiColor(n) {
  if (n == null || isNaN(n)) return T.textDim;
  if (n > 0) return T.green;
  if (n < 0) return T.red;
  return T.textDim;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Heatmap cell background for the Monthly Returns table: green/red with
// intensity scaled by |return|, saturating at ±8% (a typical strong month).
function heatColor(ret) {
  if (ret == null || isNaN(ret)) return "transparent";
  const a = Math.min(0.8, 0.12 + (Math.abs(ret) / 8) * 0.6);
  return ret >= 0
    ? `rgba(125, 211, 164, ${a.toFixed(2)})`
    : `rgba(232, 140, 140, ${a.toFixed(2)})`;
}

function chartTitle(pctMode, comparing, showTotalReturn) {
  if (!pctMode) return "Priced positions in USD";
  if (comparing && showTotalReturn) return "Return with net income vs SPY price";
  if (comparing) return "Price return vs SPY";
  if (showTotalReturn) return "Price return and return with net income";
  return "Price return";
}

// Asset classes eligible for the performance chart. Kept in sync with
// INCLUDED_CLASSES in api/perf-history.js (duplicated, not imported — the
// server module isn't reachable from client bundles).
const PERF_ELIGIBLE_CLASSES = new Set([
  "Stocks",
  "BRA Stocks",
  "Alternative",
  "Real Estate",
  "Bonds",
  "Bank Bonds",
  "BRA Fixed Income",
  "Unallocated USD",
]);

const PERIODS = [
  { label: "1M",  days: 30 },
  { label: "6M",  days: 182 },
  { label: "YTD", ytd: true },
  { label: "1Y",  days: 365 },
  { label: "5Y",  days: 1825 },
  { label: "MAX", days: Infinity },
];

// Per-card period options for the analytics cards (Risk & Drawdown, Monthly
// Returns, Invested vs Growth, Total Net Worth History). Same windows as
// PERIODS minus 1M — a month is too short for risk stats to mean anything.
const ANALYTICS_PERIODS = ["6M", "YTD", "1Y", "5Y", "MAX"];

// Slice rows (each carrying an ISO `date`) down to a period window.
function sliceByPeriod(rows, periodLabel) {
  if (!rows?.length || periodLabel === "MAX") return rows || [];
  const p = PERIODS.find((x) => x.label === periodLabel);
  if (!p) return rows;
  let cutoff = null;
  if (p.ytd) cutoff = `${new Date().getFullYear()}-01-01`;
  else if (p.days !== Infinity) {
    cutoff = new Date(Date.now() - p.days * 86400000).toISOString().slice(0, 10);
  }
  if (!cutoff) return rows;
  return rows.filter((r) => r.date >= cutoff);
}

// Gold-solid period selector shared by the analytics cards (same visual as
// the main chart's PERIODS selector).
function PeriodPills({ value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 2, marginBottom: 16, flexWrap: "wrap" }}>
      {ANALYTICS_PERIODS.map((label) => {
        const active = value === label;
        return (
          <button
            key={label}
            onClick={() => onChange(label)}
            style={{
              fontFamily: FONT_MONO,
              fontSize: 11,
              letterSpacing: "0.08em",
              padding: "5px 12px",
              border: `1px solid ${active ? T.gold : T.border}`,
              borderRadius: 4,
              background: active ? T.gold : T.cardElev,
              color: active ? T.bg : T.textDim,
              cursor: "pointer",
              transition: "color 0.15s, background 0.15s, border-color 0.15s",
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function getWindowData(rawData, period, divEvents, pricedTransactions, incomeAvailable) {
  if (!rawData.length) return { data: [], lastPortfolio: null, lastSpy: null, lastUSD: null, lastTotalReturn: null };

  const p = PERIODS.find((x) => x.label === period) || PERIODS.find((x) => x.label === "1Y");
  let cutoff = null;
  if (p.ytd) {
    cutoff = `${new Date().getFullYear()}-01-01`;
  } else if (p.days !== Infinity) {
    const d = new Date(Date.now() - p.days * 86400 * 1000);
    cutoff = d.toISOString().slice(0, 10);
  }

  let startIdx = 0;
  if (cutoff) {
    const found = rawData.findIndex((d) => d.date >= cutoff);
    startIdx = found >= 0 ? found : rawData.length - 1;
  }

  const slice = rawData.slice(startIdx);
  if (!slice.length) return { data: [], lastPortfolio: null, lastSpy: null, lastUSD: null, lastTotalReturn: null };

  const baseP = slice[0].portfolio;
  const baseS = slice[0].spy;
  const toWin = (v, base) => +((((1 + v / 100) / (1 + base / 100) - 1) * 100).toFixed(2));

  const income = incomeAvailable
    ? returnsWithIncome(slice, divEvents, pricedTransactions, localTodayISO())
    : null;
  const data = slice.map((d, i) => {
    const portfolio = toWin(d.portfolio, baseP);
    const spy = toWin(d.spy, baseS);
    const totalReturn = income?.series[i] ?? null;
    return {
      date: d.date,
      dateTs: new Date(d.date + "T00:00:00Z").getTime(),
      portfolio,
      spy,
      usd: d.usd,
      totalReturn,
    };
  });

  const last = data[data.length - 1];
  return {
    data,
    lastPortfolio: last.portfolio,
    lastSpy: last.spy,
    lastUSD: last.usd,
    lastTotalReturn: last.totalReturn,
    netIncome: income?.netIncome ?? null,
  };
}

// Fixed display order + color for the Composition Evolution card. Distinct
// from PERF_ELIGIBLE_CLASSES only in that BRA Fixed Income is excluded (no
// market price source, cannot be reconstructed historically — see CONTEXT.md).
const COMPOSITION_CLASS_ORDER = [
  "Stocks",
  "BRA Stocks",
  "Alternative",
  "Real Estate",
  "Bonds",
  "Bank Bonds",
  "Unallocated USD",
];

const COMPOSITION_COLORS = {
  "Stocks": T.blue,
  "BRA Stocks": T.green,
  "Alternative": T.orange,
  "Real Estate": "#a78bfa",
  "Bonds": "#5eead4",
  "Bank Bonds": T.gold,
  "Unallocated USD": T.textDim,
};

// Composition Evolution's "Ticker" view can have far more series than the
// 7 asset classes, so colors are assigned by cycling this palette (sorted by
// each ticker's total contribution) instead of a fixed per-key map.
const TICKER_PALETTE = [
  T.blue, T.green, T.orange, "#a78bfa", "#5eead4", T.gold, "#f472b6",
  T.red, "#38bdf8", "#facc15", "#4ade80", "#c084fc", T.textDim,
];

// Distinct from PERIODS (1M/6M/YTD/1Y/5Y/MAX, used by the TWR chart above) —
// the composition card only needs long-horizon windows.
const COMPOSITION_PERIODS = [
  { label: "1Y", days: 365 },
  { label: "2Y", days: 730 },
  { label: "5Y", days: 1825 },
  { label: "All", days: Infinity },
];

// Slices a { dates, classValues } series to a period window. Same cutoff
// pattern as getWindowData, but client-side over composition.dates (which are
// sparse — only real transaction dates, not a daily grid).
function getCompositionWindow(merged, period) {
  const dates = merged?.dates || [];
  if (!dates.length) return { dates: [], classValues: {} };

  const p = COMPOSITION_PERIODS.find((x) => x.label === period) || COMPOSITION_PERIODS[0];
  let cutoff = null;
  if (p.days !== Infinity) {
    cutoff = new Date(Date.now() - p.days * 86400 * 1000).toISOString().slice(0, 10);
  }

  let startIdx = 0;
  if (cutoff) {
    const found = dates.findIndex((d) => d >= cutoff);
    startIdx = found >= 0 ? found : dates.length - 1;
  }

  const slicedDates = dates.slice(startIdx);
  const classValues = {};
  for (const [cls, arr] of Object.entries(merged.classValues || {})) {
    classValues[cls] = arr.slice(startIdx);
  }
  return { dates: slicedDates, classValues };
}

function KpiCard({ label, value, color }) {
  return (
    <div className="kpi-card" style={{background:T.cardElev, border:"1px solid "+T.borderSoft, borderRadius:4}}>
      <div
        style={{
          fontFamily: FONT_MONO,
          fontSize: 10,
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: T.textDim,
          marginBottom: 8,
        }}
      >
        {label}
      </div>
      <div className="kpi-value"
        style={{
          fontFamily: FONT_MONO,
          "--length": Math.max(1, String(value).length),
          fontWeight: 700,
          color: color || T.text,
          letterSpacing: "-0.02em",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function CustomTooltip({ active, payload, label, valuesHidden }) {
  if (!active || !payload?.length) return null;
  // label arrives as a Unix-ms timestamp when XAxis type="number"
  const dateLabel = typeof label === "number"
    ? new Date(label).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : label;
  return (
    <div
      style={{
        background: T.cardElev,
        border: `1px solid ${T.border}`,
        borderRadius: 4,
        padding: "10px 14px",
        fontFamily: FONT_MONO,
        fontSize: 12,
      }}
    >
      <div style={{ color: T.textDim, marginBottom: 6 }}>{dateLabel}</div>
      {payload.map((p) => (
        <div key={p.dataKey} style={{ color: p.color, marginBottom: 2 }}>
          {p.name}:{" "}
          {p.dataKey === "usd"
            ? (valuesHidden ? "$ ••••" : fmtUSD(p.value))
            : `${p.value > 0 ? "+" : ""}${p.value?.toFixed(2)}%`}
        </div>
      ))}
    </div>
  );
}

// Width reserved for the frozen Ticker column (kept in sync between header,
// body and TOTAL row so the sticky offset lines up).
const TICKER_COL_WIDTH = 92;

function aggFromRows(rows) {
  const totalCost = rows.reduce((s, r) => s + r.totalCost, 0);
  const totalValue = rows.reduce((s, r) => s + r.totalValue, 0);
  const totalGainLoss = totalValue - totalCost;
  const gainLossPct = totalCost > 0 ? (totalValue / totalCost - 1) * 100 : null;
  const hasDivData = rows.some((r) => r.divTtm != null);
  const divTtmSum = hasDivData ? rows.reduce((s, r) => s + (r.divTtm ?? 0), 0) : null;
  const totalDiv = hasDivData ? rows.reduce((s, r) => s + (r.totalDiv ?? 0), 0) : null;
  const yoc = hasDivData && totalCost > 0 ? (divTtmSum / totalCost) * 100 : null;
  return { totalCost, totalValue, totalGainLoss, gainLossPct, divTtmSum, totalDiv, yoc };
}

// Filter-only popover for the Ticker column header. Anchored to the clicked
// filter icon (position: fixed, clamped to viewport). Independent of sort,
// which stays on the header text click (handleSort).
function TickerFilterPopover({ anchor, onClose, options, selected, onChange }) {
  const ref = useRef(null);

  useEffect(() => {
    function handle(e) {
      if (ref.current && !ref.current.contains(e.target) && !(anchor && anchor.contains(e.target))) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handle);
    document.addEventListener("touchstart", handle);
    return () => {
      document.removeEventListener("mousedown", handle);
      document.removeEventListener("touchstart", handle);
    };
  }, [onClose, anchor]);

  const rect = anchor?.getBoundingClientRect();
  const POPOVER_W = 180;
  const posStyle = rect
    ? {
        position: "fixed",
        top: rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - POPOVER_W - 8)),
        zIndex: 50,
        width: POPOVER_W,
      }
    : { display: "none" };

  return (
    <div
      ref={ref}
      style={{
        ...posStyle,
        background: T.cardElev,
        border: `1px solid ${T.border}`,
        boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
        padding: 10,
        maxHeight: 280,
        overflowY: "auto",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <button
          onClick={() => onChange(new Set(options))}
          style={{ background: "transparent", border: "none", color: T.gold, fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", cursor: "pointer", padding: 0 }}
        >
          All
        </button>
        <button
          onClick={() => onChange(new Set())}
          style={{ background: "transparent", border: "none", color: T.textDim, fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", cursor: "pointer", padding: 0 }}
        >
          Clear
        </button>
      </div>
      {options.map((opt) => (
        <label key={opt} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={selected.has(opt)}
            onChange={() => {
              const next = new Set(selected);
              next.has(opt) ? next.delete(opt) : next.add(opt);
              onChange(next);
            }}
            style={{ accentColor: T.gold }}
          />
          <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.text }}>{opt}</span>
        </label>
      ))}
    </div>
  );
}

// Wraps a horizontally-scrollable table with edge fades (always shown while
// the content overflows) and a one-shot animated "Swipe" hint pill that
// teaches the horizontal-scroll gesture. Fades are persistent; the pill
// keeps bouncing to draw attention until the user actually scrolls
// horizontally, then it's dismissed globally (localStorage flag, no
// per-user scoping - low-risk UI preference).
const SCROLL_HINT_SEEN_KEY = "scrollHintSeen";

function ScrollHintTable({ children, style, leftFadeOffset = 0, fadeBg = T.card }) {
  const scrollRef = useRef(null);
  const [showLeftFade, setShowLeftFade] = useState(false);
  const [showRightFade, setShowRightFade] = useState(false);
  const [pillPhase, setPillPhase] = useState("hidden"); // "hidden" | "visible" | "fading"
  const [bounce, setBounce] = useState(false);

  function hasSeenHint() {
    try {
      return localStorage.getItem(SCROLL_HINT_SEEN_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function dismissPill() {
    try {
      localStorage.setItem(SCROLL_HINT_SEEN_KEY, "1");
    } catch (e) {}
    setPillPhase((p) => (p === "hidden" ? p : "fading"));
    setTimeout(() => setPillPhase((p) => (p === "fading" ? "hidden" : p)), 320);
  }

  function measure() {
    const el = scrollRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 1;
    setShowRightFade(overflow && el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
    setShowLeftFade(el.scrollLeft > 4);
    if (overflow && !hasSeenHint()) {
      setPillPhase((p) => (p === "hidden" ? "visible" : p));
    }
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    measure();
    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    } else {
      window.addEventListener("resize", measure);
    }
    return () => {
      if (ro) ro.disconnect();
      else window.removeEventListener("resize", measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pillPhase !== "visible") return;
    let reduceMotion = false;
    try {
      reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {}
    if (reduceMotion) return;
    const id = setInterval(() => {
      setBounce((b) => !b);
    }, 700);
    return () => clearInterval(id);
  }, [pillPhase]);

  function handleScroll() {
    measure();
    const el = scrollRef.current;
    if (el && el.scrollLeft > 4) dismissPill();
  }

  return (
    <div style={{ position: "relative" }}>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", ...style }}
      >
        {children}
      </div>
      {showRightFade && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            right: 0,
            width: 28,
            pointerEvents: "none",
            background: `linear-gradient(to right, transparent, ${fadeBg} 75%)`,
          }}
        />
      )}
      {showLeftFade && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: leftFadeOffset,
            width: 28,
            pointerEvents: "none",
            background: `linear-gradient(to left, transparent, ${fadeBg} 75%)`,
          }}
        />
      )}
      {pillPhase !== "hidden" && (
        <div
          style={{
            position: "absolute",
            bottom: 8,
            right: 10,
            background: "rgba(19,22,27,0.9)",
            border: `1px solid ${T.borderSoft}`,
            borderRadius: 12,
            padding: "4px 10px",
            display: "flex",
            alignItems: "center",
            fontFamily: FONT_MONO,
            fontSize: 10,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: T.textDim,
            opacity: pillPhase === "visible" ? 1 : 0,
            transition: "opacity 0.3s ease",
            pointerEvents: "none",
            whiteSpace: "nowrap",
          }}
        >
          <span>Swipe</span>
          <ChevronRight
            size={12}
            color={T.gold}
            style={{ marginLeft: 3, transform: bounce ? "translateX(6px)" : "translateX(0)", transition: "transform 0.7s ease-in-out" }}
          />
          <ChevronRight
            size={12}
            color={T.gold}
            style={{ marginLeft: -8, transform: bounce ? "translateX(6px)" : "translateX(0)", transition: "transform 0.7s ease-in-out" }}
          />
        </div>
      )}
    </div>
  );
}

function PositionPerformanceTable({ rows, valuesHidden, open, onToggle }) {
  const [sortCol, setSortCol] = useState("ticker");
  const [sortDir, setSortDir] = useState("asc");
  const [grouped, setGrouped] = useState(true);
  const [collapsedClasses, setCollapsedClasses] = useState(() => new Set());
  const [tickerFilter, setTickerFilter] = useState(() => new Set());
  const [tickerFilterOpen, setTickerFilterOpen] = useState(false);
  const tickerFilterIconRef = useRef(null);

  // Ticker universe for the filter popover - always derived from the
  // unfiltered rows so the popover lists every ticker, not just visible ones.
  const allTickers = useMemo(() => [...new Set(rows.map((r) => r.ticker))].sort(), [rows]);

  const filteredRows = useMemo(
    () => (tickerFilter.size === 0 ? rows : rows.filter((r) => tickerFilter.has(r.ticker))),
    [rows, tickerFilter]
  );

  // Auto-collapse all groups when switching to grouped mode or on mount (default grouped=true).
  useEffect(() => {
    if (grouped && rows.length > 0) {
      const map = {};
      for (const row of rows) {
        const cls = row.assetClass || "Uncategorized";
        if (!map[cls]) map[cls] = [];
        map[cls].push(row);
      }
      setCollapsedClasses(new Set(Object.keys(map)));
    }
  }, [grouped]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleClass(cls) {
    setCollapsedClasses((prev) => {
      const next = new Set(prev);
      next.has(cls) ? next.delete(cls) : next.add(cls);
      return next;
    });
  }

  function sortRows(arr) {
    return [...arr].sort((a, b) => {
      const av = a[sortCol], bv = b[sortCol];
      if (typeof av === "string") return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      const an = av ?? (sortDir === "asc" ? Infinity : -Infinity);
      const bn = bv ?? (sortDir === "asc" ? Infinity : -Infinity);
      return sortDir === "asc" ? an - bn : bn - an;
    });
  }

  const sortedRows = useMemo(() => sortRows(filteredRows), [filteredRows, sortCol, sortDir]);

  const totals = useMemo(() => aggFromRows(filteredRows), [filteredRows]);

  // Group rows by assetClass, each group sorted by sortCol.
  const classGroups = useMemo(() => {
    if (!grouped) return null;
    const map = {};
    for (const row of filteredRows) {
      const cls = row.assetClass || "Uncategorized";
      if (!map[cls]) map[cls] = [];
      map[cls].push(row);
    }
    return Object.entries(map)
      .map(([cls, clsRows]) => ({ cls, rows: sortRows(clsRows), ...aggFromRows(clsRows) }))
      .sort((a, b) => b.totalValue - a.totalValue);
  }, [filteredRows, grouped, sortCol, sortDir]);

  function handleSort(col) {
    if (col === sortCol) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortCol(col); setSortDir("desc"); }
  }

  const COLS = [
    { key: "ticker",       label: "Ticker",          align: "left"  },
    { key: "qty",          label: "Qty",             align: "right" },
    { key: "avgCost",      label: "Avg Cost",        align: "right" },
    { key: "currentPrice", label: "Price",           align: "right" },
    { key: "totalCost",    label: "Total Cost",      align: "right" },
    { key: "totalValue",   label: "Current Value",   align: "right" },
    { key: "gainLossPct",  label: "Gain/Loss %",     align: "right" },
    { key: "totalGainLoss",label: "Total Gain/Loss", align: "right" },
    { key: "divTtm",       label: "Div TTM",         align: "right" },
    { key: "yoc",          label: "YoC %",           align: "right" },
  ];

  const thBase = {
    fontFamily: FONT_MONO,
    fontSize: 10,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    fontWeight: 500,
    padding: "8px 12px",
    borderBottom: `1px solid ${T.border}`,
    whiteSpace: "nowrap",
    cursor: "pointer",
    userSelect: "none",
  };
  const tdBase = {
    fontFamily: FONT_MONO,
    fontSize: 12,
    padding: "9px 12px",
    textAlign: "right",
    borderBottom: `1px solid ${T.borderSoft}`,
    color: T.text,
    whiteSpace: "nowrap",
  };

  function stickyCol(bg, zIndex = 1) {
    return {
      position: "sticky",
      left: 0,
      zIndex,
      background: bg,
      width: TICKER_COL_WIDTH,
      minWidth: TICKER_COL_WIDTH,
      borderRight: `1px solid ${T.border}`,
    };
  }

  function sortIndicator(col) {
    if (col !== sortCol) return " ↕";
    return sortDir === "asc" ? " ↑" : " ↓";
  }

  function renderCell(row, col) {
    const gainColor = row.totalGainLoss > 0 ? T.green : row.totalGainLoss < 0 ? T.red : T.textDim;
    const pctColor  = row.gainLossPct  > 0 ? T.green : row.gainLossPct  < 0 ? T.red : T.textDim;
    switch (col.key) {
      case "ticker":
        return (
          <td key={col.key} style={{ ...tdBase, ...stickyCol(T.card), textAlign: "left", color: T.gold, letterSpacing: "0.06em", fontWeight: 600 }}>
            {row.ticker}
            {row.source && <small style={{ display: "block", color: T.textDim, letterSpacing: 0 }}>
              {row.source === "cost" ? "At cost" : "Market"}
            </small>}
          </td>
        );
      case "qty":           return <td key={col.key} style={tdBase}>{valuesHidden ? "••••" : fmtQty(row.qty)}</td>;
      case "avgCost":       return <td key={col.key} style={tdBase}>{valuesHidden ? "$ ••••" : fmtPrice(row.avgCost)}</td>;
      case "currentPrice":  return <td key={col.key} style={tdBase}>{valuesHidden ? "$ ••••" : fmtPrice(row.currentPrice)}</td>;
      case "totalCost":     return <td key={col.key} style={tdBase}>{valuesHidden ? "$ ••••" : fmtUSD(row.totalCost)}</td>;
      case "totalValue":    return <td key={col.key} style={tdBase}>{valuesHidden ? "$ ••••" : fmtUSD(row.totalValue)}</td>;
      case "gainLossPct":
        return <td key={col.key} style={{ ...tdBase, color: pctColor, fontWeight: 600 }}>{row.gainLossPct != null ? `${row.gainLossPct > 0 ? "+" : ""}${row.gainLossPct.toFixed(2)}%` : "—"}</td>;
      case "totalGainLoss":
        return <td key={col.key} style={{ ...tdBase, color: gainColor }}>{valuesHidden ? "$ ••••" : `${row.totalGainLoss > 0 ? "+" : ""}${fmtUSD(row.totalGainLoss)}`}</td>;
      case "divTtm":
        if (row.divTtm == null) return <td key={col.key} style={{ ...tdBase, color: T.textFaint }}>{"—"}</td>;
        return <td key={col.key} style={tdBase}>{valuesHidden ? "$ ••••" : fmtPrice(row.divTtm)}</td>;
      case "yoc":
        if (row.yoc == null) return <td key={col.key} style={{ ...tdBase, color: T.textFaint }}>{"—"}</td>;
        return <td key={col.key} style={{ ...tdBase, color: T.textDim }}>{`${row.yoc.toFixed(2)}%`}</td>;
      default: return <td key={col.key} style={tdBase}>—</td>;
    }
  }

  // Renders a summary row (TOTAL or per-class header). `label` appears in the sticky
  // Ticker cell. When `collapsible` is set, a chevron is shown to expand/collapse.
  function renderSummaryRow(label, agg, bg, zIndex = 2, collapsible = false, collapsed = false) {
    const summaryTd = { ...tdBase, background: bg, fontWeight: 600, borderBottom: `1px solid ${T.border}`, borderTop: `1px solid ${T.border}` };
    const gainColor = agg.totalGainLoss > 0 ? T.green : agg.totalGainLoss < 0 ? T.red : T.textDim;
    const pctColor  = agg.gainLossPct  > 0 ? T.green : agg.gainLossPct  < 0 ? T.red : T.textDim;
    return COLS.map((col) => {
      switch (col.key) {
        case "ticker":
          return (
            <td key={col.key} style={{ ...summaryTd, ...stickyCol(bg, zIndex), textAlign: "left", color: T.text, letterSpacing: "0.08em", fontSize: 11 }}>
              {collapsible ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <ChevronDown
                    size={11}
                    color={T.textFaint}
                    style={{ transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)", transition: "transform 0.15s", flexShrink: 0 }}
                  />
                  {label}
                </span>
              ) : label}
            </td>
          );
        case "totalCost":
          return <td key={col.key} style={summaryTd}>{valuesHidden ? "$ ••••" : fmtUSD(agg.totalCost)}</td>;
        case "totalValue":
          return <td key={col.key} style={summaryTd}>{valuesHidden ? "$ ••••" : fmtUSD(agg.totalValue)}</td>;
        case "gainLossPct":
          return <td key={col.key} style={{ ...summaryTd, color: pctColor }}>{agg.gainLossPct != null ? `${agg.gainLossPct > 0 ? "+" : ""}${agg.gainLossPct.toFixed(2)}%` : "—"}</td>;
        case "totalGainLoss":
          return <td key={col.key} style={{ ...summaryTd, color: gainColor }}>{valuesHidden ? "$ ••••" : `${agg.totalGainLoss > 0 ? "+" : ""}${fmtUSD(agg.totalGainLoss)}`}</td>;
        case "divTtm":
          if (agg.divTtmSum == null) return <td key={col.key} style={{ ...summaryTd, color: T.textFaint }}>{"—"}</td>;
          return <td key={col.key} style={summaryTd}>{valuesHidden ? "$ ••••" : fmtPrice(agg.divTtmSum)}</td>;
        case "yoc":
          if (agg.yoc == null) return <td key={col.key} style={{ ...summaryTd, color: T.textFaint }}>{"—"}</td>;
          return <td key={col.key} style={{ ...summaryTd, color: T.textDim }}>{`${agg.yoc.toFixed(2)}%`}</td>;
        default: return <td key={col.key} style={summaryTd} />;
      }
    });
  }

  return (
    <div style={{ marginTop: 28 }}>
      {/* Card header — same pattern as Rebalance Suggestions */}
      <button
        onClick={onToggle}
        style={{
          width: "100%",
          background: T.card,
          border: `1px solid ${T.borderSoft}`,
          borderRadius: open ? "4px 4px 0 0" : 4,
          padding: "14px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: T.text,
          cursor: "pointer",
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontFamily: FONT_MONO,
            fontSize: 11,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: T.gold,
          }}
        >
          <BarChart2 size={14} strokeWidth={2} />
          Position Performance
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {open && (
            <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 6 }}>
              {[["class", "By Class"], ["ticker", "By Ticker"]].map(([mode, label]) => {
                const active = (mode === "class") === grouped;
                return (
                  <button
                    key={mode}
                    onClick={() => setGrouped(mode === "class")}
                    style={{
                      background: active ? T.gold : T.cardElev,
                      border: `1px solid ${active ? T.gold : T.border}`,
                      borderRadius: 4,
                      color: active ? T.bg : T.textDim,
                      fontFamily: FONT_MONO,
                      fontSize: 11,
                      letterSpacing: "0.08em",
                      padding: "5px 12px",
                      cursor: "pointer",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          <ChevronDown
            size={16}
            style={{
              color: T.textDim,
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 0.2s",
            }}
          />
        </div>
      </button>

      {open && (
        <div
          style={{
            background: T.card,
            border: `1px solid ${T.borderSoft}`,
            borderTop: "none",
            borderRadius: "0 0 4px 4px",
            marginTop: -1,
            overflow: "hidden",
          }}
        >
          <ScrollHintTable leftFadeOffset={TICKER_COL_WIDTH}>
            <table style={{ width: "100%", minWidth: 1060, borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {COLS.map((col) => (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      style={{
                        ...thBase,
                        ...(col.key === "ticker" ? stickyCol(T.card, 3) : null),
                        textAlign: col.align,
                        color: col.key === sortCol ? T.textDim : T.textFaint,
                      }}
                    >
                      {col.label}
                      <span style={{ opacity: col.key === sortCol ? 0.9 : 0.35 }}>{sortIndicator(col.key)}</span>
                      {col.key === "ticker" && (
                        <span
                          ref={tickerFilterIconRef}
                          onClick={(e) => {
                            e.stopPropagation();
                            setTickerFilterOpen((v) => !v);
                          }}
                          style={{ display: "inline-flex", marginLeft: 6, verticalAlign: "middle", cursor: "pointer" }}
                        >
                          <Filter size={11} color={tickerFilter.size > 0 ? T.gold : T.textFaint} />
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={COLS.length} style={{ padding: "20px", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                      No tickers match the selected filter.
                    </td>
                  </tr>
                ) : (
                  <>
                    {/* Always-visible TOTAL row */}
                    <tr>{renderSummaryRow("TOTAL", totals, T.cardElev, 2)}</tr>

                    {grouped && classGroups ? (
                      classGroups.map(({ cls, rows: clsRows, ...agg }) => {
                        const isCollapsed = collapsedClasses.has(cls);
                        return (
                          <Fragment key={`cls-${cls}`}>
                            <tr onClick={() => toggleClass(cls)} style={{ cursor: "pointer" }}>
                              {renderSummaryRow(cls, agg, T.bg, 2, true, isCollapsed)}
                            </tr>
                            {!isCollapsed && clsRows.map((row) => (
                              <tr key={row.ticker}>{COLS.map((col) => renderCell(row, col))}</tr>
                            ))}
                          </Fragment>
                        );
                      })
                    ) : (
                      sortedRows.map((row) => (
                        <tr key={row.ticker}>{COLS.map((col) => renderCell(row, col))}</tr>
                      ))
                    )}
                  </>
                )}
              </tbody>
            </table>
          </ScrollHintTable>
        </div>
      )}

      {tickerFilterOpen && (
        <TickerFilterPopover
          anchor={tickerFilterIconRef.current}
          onClose={() => setTickerFilterOpen(false)}
          options={allTickers}
          selected={tickerFilter}
          onChange={setTickerFilter}
        />
      )}
    </div>
  );
}

// Multi-select filter chip: trigger button + TickerFilterPopover, deferring the
// commit of the selection (and therefore any downstream refetch) until the
// popover closes. The popover itself updates a local `draft` Set on every
// checkbox click for instant visual feedback; `onCommit` only fires once, on
// close, so callers don't refetch on every individual checkbox toggle.
function FilterChip({ label, options, committed, onCommit }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(committed);
  const btnRef = useRef(null);

  function handleOpen() {
    setDraft(committed);
    setOpen(true);
  }

  function handleClose() {
    setOpen(false);
    onCommit(draft);
  }

  const active = committed.size > 0;
  const triggerText = active ? [...committed].sort().join(", ") : label;

  return (
    <div style={{ position: "relative" }}>
      <button
        ref={btnRef}
        onClick={handleOpen}
        style={{
          background: T.cardElev,
          border: `1px solid ${active ? T.gold : T.border}`,
          borderRadius: 4,
          color: T.text,
          fontFamily: FONT_MONO,
          fontSize: 12,
          padding: "5px 10px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: 6,
          maxWidth: 170,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{triggerText}</span>
        <span style={{ color: T.textDim, fontSize: 9 }}>▾</span>
      </button>
      {open && (
        <TickerFilterPopover
          anchor={btnRef.current}
          onClose={handleClose}
          options={options}
          selected={draft}
          onChange={setDraft}
        />
      )}
    </div>
  );
}

// Small 2-option pill toggle (e.g. Class/Ticker, Area/River) — a more
// compact variant of the period pills, used for secondary view switches.
function SegmentedToggle({ options, value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 2 }}>
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            style={{
              fontFamily: FONT_MONO,
              fontSize: 10,
              letterSpacing: "0.06em",
              padding: "5px 10px",
              border: `1px solid ${active ? T.gold : T.border}`,
              borderRadius: 4,
              background: active ? T.gold : T.cardElev,
              color: active ? T.bg : T.textDim,
              cursor: "pointer",
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function CompositionTooltip({ active, payload, label, valuesHidden }) {
  if (!active || !payload?.length) return null;
  const dateLabel = typeof label === "number"
    ? new Date(label).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : label;
  const total = payload.reduce((s, p) => s + (Number(p.value) || 0), 0);
  return (
    <div
      style={{
        background: T.cardElev,
        border: `1px solid ${T.border}`,
        borderRadius: 4,
        padding: "10px 14px",
        fontFamily: FONT_MONO,
        fontSize: 12,
      }}
    >
      <div style={{ color: T.textDim, marginBottom: 6 }}>{dateLabel}</div>
      {payload
        .slice()
        .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
        .map((p) => {
          const pct = total > 0 ? (Number(p.value) || 0) / total * 100 : 0;
          return (
            <div key={p.dataKey} style={{ color: p.color, marginBottom: 2 }}>
              {p.name}: {valuesHidden ? "$ ••••" : fmtUSD(p.value)} ({pct.toFixed(1)}%)
            </div>
          );
        })}
    </div>
  );
}

// Custom paginated legend — the native recharts <Legend> doesn't paginate,
// and ~7 asset classes don't fit on one line on iPhone-width screens.
function CompositionLegend({ classList, colors, page, setPage, pageSize = 4 }) {
  if (!classList.length) return null;
  const totalPages = Math.max(1, Math.ceil(classList.length / pageSize));
  const clampedPage = Math.min(page, totalPages - 1);
  const start = clampedPage * pageSize;
  const pageItems = classList.slice(start, start + pageSize);

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 10 }}>
      <button
        onClick={() => setPage((p) => Math.max(0, p - 1))}
        disabled={clampedPage === 0}
        style={{
          background: "transparent",
          border: "none",
          padding: 2,
          cursor: clampedPage === 0 ? "default" : "pointer",
          color: clampedPage === 0 ? T.textFaint : T.textDim,
          display: "flex",
        }}
      >
        <ChevronLeft size={14} />
      </button>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center", minWidth: 0 }}>
        {pageItems.map((cls) => (
          <div key={cls} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: colors[cls] || T.textDim, flexShrink: 0 }} />
            <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.textDim, whiteSpace: "nowrap" }}>{cls}</span>
          </div>
        ))}
      </div>
      <button
        onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        disabled={clampedPage >= totalPages - 1}
        style={{
          background: "transparent",
          border: "none",
          padding: 2,
          cursor: clampedPage >= totalPages - 1 ? "default" : "pointer",
          color: clampedPage >= totalPages - 1 ? T.textFaint : T.textDim,
          display: "flex",
        }}
      >
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

// "Composition Evolution" card — stacked-area chart of asset-class weight
// over time, normalized to 100% (recharts stackOffset="expand"). Has its own
// independent Asset Class / Ticker filter (same FilterChip dropdown used by
// the Portfolio Performance & Net Worth card above), separate from that
// card's filter chips — hiding a class here removes it from the underlying
// data, so the stack renormalizes to 100% among whatever remains.
function CompositionCard({
  mergedComposition,
  mergedTickerComposition,
  valuesHidden,
  assetClassOptions,
  assetClassFilter,
  onCommitAssetClassFilter,
  tickerOptions,
  tickerFilter,
  onCommitTickerFilter,
  filtersActive,
  onClearFilters,
}) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState("1Y");
  const [legendPage, setLegendPage] = useState(0);
  const [viewBy, setViewBy] = useState("class"); // "class" | "ticker"
  const [chartStyle, setChartStyle] = useState("area"); // "area" (0-100% expand) | "river" (streamgraph)

  // `mergedTickerComposition` reuses the same `{ dates, classValues }` shape
  // as `mergedComposition` (see PerformanceView) so `getCompositionWindow`
  // works unmodified for both — its keys are ticker symbols instead of asset
  // class names when viewBy === "ticker".
  const activeComposition = viewBy === "ticker" ? mergedTickerComposition : mergedComposition;

  const windowed = useMemo(
    () => getCompositionWindow(activeComposition, period),
    [activeComposition, period]
  );

  // Class mode keeps the fixed, hand-picked COMPOSITION_CLASS_ORDER; ticker
  // mode has no natural fixed order, so series are ranked by total
  // contribution over the visible window (largest band first).
  const classList = useMemo(() => {
    if (viewBy === "ticker") {
      return Object.keys(windowed.classValues)
        .filter((k) => (windowed.classValues[k] || []).some((v) => v > 0))
        .sort((a, b) => {
          const totalA = (windowed.classValues[a] || []).reduce((s, v) => s + v, 0);
          const totalB = (windowed.classValues[b] || []).reduce((s, v) => s + v, 0);
          return totalB - totalA;
        });
    }
    return COMPOSITION_CLASS_ORDER.filter((cls) => (windowed.classValues[cls] || []).some((v) => v > 0));
  }, [windowed, viewBy]);

  const seriesColors = useMemo(() => {
    if (viewBy !== "ticker") return COMPOSITION_COLORS;
    const map = {};
    classList.forEach((t, i) => { map[t] = TICKER_PALETTE[i % TICKER_PALETTE.length]; });
    return map;
  }, [viewBy, classList]);

  const chartRows = useMemo(() => {
    return windowed.dates.map((d, i) => {
      const row = { date: d, dateTs: new Date(d + "T00:00:00Z").getTime() };
      for (const cls of classList) {
        row[cls] = windowed.classValues[cls]?.[i] ?? 0;
      }
      return row;
    });
  }, [windowed, classList]);

  // Same calendar-boundary tick logic as the Portfolio Performance & Net
  // Worth chart above (computeXAxis) — evenly spaced regardless of how
  // transaction dates happen to cluster.
  const xAxis = useMemo(() => computeXAxis(chartRows, period), [chartRows, period]);

  const isEmpty = chartRows.length === 0;

  return (
    <div style={{ marginTop: 28 }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          width: "100%",
          background: T.card,
          border: `1px solid ${T.borderSoft}`,
          borderRadius: open ? "4px 4px 0 0" : 4,
          padding: "14px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: T.text,
          cursor: "pointer",
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontFamily: FONT_MONO,
            fontSize: 11,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: T.gold,
          }}
        >
          <Layers size={14} strokeWidth={2} />
          Composition Evolution
        </span>
        <ChevronDown
          size={16}
          style={{
            color: T.textDim,
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 0.2s",
          }}
        />
      </button>

      {open && (
        <div
          style={{
            background: T.card,
            border: `1px solid ${T.borderSoft}`,
            borderTop: "none",
            borderRadius: "0 0 4px 4px",
            padding: 20,
            marginTop: -1,
          }}
        >
          {isEmpty ? (
            <div
              style={{
                background: T.cardElev,
                borderRadius: 4,
                padding: "20px 24px",
                fontFamily: FONT_MONO,
                fontSize: 13,
                color: T.textDim,
              }}
            >
              No eligible transactions. <InfoHelp title="Composition asset classes">Composition excludes BRA Fixed Income, Cash and Unallocated BRL.</InfoHelp>
            </div>
          ) : (
            <>
              {/* Asset Class / Ticker filter chips — same dropdown component
                  used by the Portfolio Performance & Net Worth card above. */}
              {assetClassOptions.length > 0 && (
                <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <FilterChip
                    label="Asset Class"
                    options={assetClassOptions}
                    committed={assetClassFilter}
                    onCommit={onCommitAssetClassFilter}
                  />
                  <FilterChip
                    label="Ticker"
                    options={tickerOptions}
                    committed={tickerFilter}
                    onCommit={onCommitTickerFilter}
                  />
                  {filtersActive && (
                    <button
                      onClick={onClearFilters}
                      style={{
                        background: "transparent",
                        border: `1px solid ${T.border}`,
                        borderRadius: 4,
                        color: T.textDim,
                        fontFamily: FONT_MONO,
                        fontSize: 11,
                        padding: "5px 10px",
                        cursor: "pointer",
                      }}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              )}

              {/* Period pills (left, gold-fill — same style as the "Income
                  History" card's period selector in Dividends.jsx) + view
                  toggles (right): Class/Ticker grouping and Area/River
                  chart style. */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 16,
                  marginBottom: 20,
                }}
              >
                <div style={{ display: "flex", gap: 2 }}>
                  {COMPOSITION_PERIODS.map(({ label }) => {
                    const active = period === label;
                    return (
                      <button
                        key={label}
                        onClick={() => setPeriod(label)}
                        style={{
                          fontFamily: FONT_MONO,
                          fontSize: 11,
                          letterSpacing: "0.08em",
                          padding: "5px 12px",
                          border: `1px solid ${active ? T.gold : T.border}`,
                          borderRadius: 4,
                          background: active ? T.gold : T.cardElev,
                          color: active ? T.bg : T.textDim,
                          cursor: "pointer",
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <SegmentedToggle
                    options={[{ value: "class", label: "Class" }, { value: "ticker", label: "Ticker" }]}
                    value={viewBy}
                    onChange={setViewBy}
                  />
                  <SegmentedToggle
                    options={[{ value: "area", label: "Area" }, { value: "river", label: "River" }]}
                    value={chartStyle}
                    onChange={setChartStyle}
                  />
                </div>
              </div>

              <div
                style={{
                  background: T.cardElev,
                  border: `1px solid ${T.borderSoft}`,
                  borderRadius: 4,
                  padding: "20px 8px 8px",
                }}
              >
                <ResponsiveContainer width="100%" height={320}>
                  <AreaChart
                    data={chartRows}
                    stackOffset={chartStyle === "river" ? "wiggle" : "expand"}
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={T.border} horizontal={chartStyle !== "river"} />
                    <XAxis
                      dataKey="dateTs"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      ticks={xAxis.ticks}
                      tickFormatter={xAxis.tickFormatter}
                      tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                      tickLine={false}
                      axisLine={{ stroke: T.border }}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      hide={chartStyle === "river"}
                      domain={chartStyle === "river" ? ["dataMin", "dataMax"] : [0, 1]}
                      tickFormatter={(v) => `${Math.round(v * 100)}%`}
                      tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                    />
                    <Tooltip content={(props) => <CompositionTooltip {...props} valuesHidden={valuesHidden} />} />
                    {classList.map((cls) => (
                      <Area
                        key={cls}
                        type="monotone"
                        dataKey={cls}
                        name={cls}
                        stackId="composition"
                        stroke={seriesColors[cls] || T.textDim}
                        fill={seriesColors[cls] || T.textDim}
                        fillOpacity={0.55}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
                <CompositionLegend
                  classList={classList}
                  colors={seriesColors}
                  page={legendPage}
                  setPage={setLegendPage}
                />
              </div>

              <InfoHelp title="Composition Evolution">
                Excludes BRA Fixed Income
              </InfoHelp>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function PerformanceView({ auth, onAuthFail, valuesHidden, holdings }) {
  const [state, setState] = useState("idle"); // idle | loading | done | error
  const [error, setError] = useState(null);
  const [rawData, setRawData] = useState([]); // all dates, unfiltered
  const [meta, setMeta] = useState(null);
  const [period, setPeriod] = useState("1Y");
  const [comparing, setComparing] = useState(false); // false = USD chart, true = % comparison
  const [showTotalReturn, setShowTotalReturn] = useState(false); // independent toggle, adds Total Return line/KPI
  const [transactions, setTransactions] = useState([]);
  const [revision, setRevision] = useState(null);
  const [marketDay, setMarketDay] = useState(marketDayKey);
  const [incomeState, setIncomeState] = useState("loading");
  const fx = useHistoricalFx(auth, transactions, true, onAuthFail);
  useEffect(() => {
    const refresh = () => setMarketDay(marketDayKey());
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  const [transactionsLoaded, setTransactionsLoaded] = useState(false); // true once Effect A has resolved, even if txs=[]
  const [divByTicker, setDivByTicker] = useState({});
  const [divEvents, setDivEvents] = useState([]);
  const [perfCardOpen, setPerfCardOpen] = useState(true);
  const [posTableOpen, setPosTableOpen] = useState(false);
  const [riskOpen, setRiskOpen] = useState(false);
  const [monthlyOpen, setMonthlyOpen] = useState(false);
  const [investedOpen, setInvestedOpen] = useState(false);
  const [nwHistOpen, setNwHistOpen] = useState(false);
  // Per-card period windows (Asset Class/Ticker scope comes from the page's
  // global filter chips, which feed filteredTransactions → rawData → here).
  const [riskPeriod, setRiskPeriod] = useState("MAX");
  const [monthlyPeriod, setMonthlyPeriod] = useState("MAX");
  const [investedPeriod, setInvestedPeriod] = useState("MAX");
  const [nwPeriod, setNwPeriod] = useState("MAX");
  // Monthly TOTAL net-worth snapshots (all assets, incl. Cash / BRA Fixed
  // Income) written by App.jsx on load; accumulates organically month by month.
  const [nwHistory, setNwHistory] = useState([]); // [{ month: "YYYY-MM", value }]
  const [assetClassFilter, setAssetClassFilter] = useState(() => new Set()); // include-filter, empty = all
  const [tickerFilter, setTickerFilter] = useState(() => new Set()); // include-filter, empty = all
  const [includeDell, setIncludeDell] = useState(true);
  const [resolvedPerfTransactions, setResolvedPerfTransactions] = useState(null);
  const dellExcluded = isDellExcluded(includeDell, tickerFilter);
  // Only the Dell exclusion is shared with cards that own independent filters.
  const scopedTransactions = useMemo(
    () => transactions.filter((tx) => includesPerformanceTicker(tx.ticker, dellExcluded)),
    [transactions, dellExcluded]
  );
  // Composition Evolution's own Asset Class/Ticker filter — independent of
  // assetClassFilter/tickerFilter above (that pair drives the TWR chart).
  const [compAssetClassFilter, setCompAssetClassFilter] = useState(() => new Set());
  const [compTickerFilter, setCompTickerFilter] = useState(() => new Set());
  // Raw per-ticker composition series for the FULL portfolio, fetched once
  // (Effect C below) and never re-fetched when the card's own Asset
  // Class/Ticker filter changes — that filter is applied client-side over
  // `tickerValues`, so toggling it is instant instead of waiting on a fresh
  // Twelve Data/brapi round-trip.
  const [compositionRaw, setCompositionRaw] = useState({ dates: [], tickerValues: {}, tickerClass: {} });

  // ── Effect A: raw, unfiltered load on auth change ──────────────────────────
  // Loads transactions + bond income + dividend events. These also feed the
  // Position Performance keeps its own filters, plus the shared Dell scope.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setError(null);
    setTransactions([]);
    setTransactionsLoaded(false);
    setRawData([]);
    setMeta(null);
    setDivEvents([]);
    setIncomeState("loading");
    setDivByTicker({});
    setAssetClassFilter(new Set());
    setTickerFilter(new Set());
    setIncludeDell(true);
    setResolvedPerfTransactions(null);
    setCompAssetClassFilter(new Set());
    setCompTickerFilter(new Set());
    setCompositionRaw({ dates: [], tickerValues: {}, tickerClass: {} });

    (async () => {
      try {
        const { transactions: txs, bondIncome, revision } = await loadTransactions(auth);
        if (cancelled) return;
        setRevision(revision);
        setTransactions(txs);
        setTransactionsLoaded(true);

        // Applies an /api/dividends response (cached or fresh) — shared between
        // the optimistic cached render and the background-refreshed one below.
        const applyDivJson = (json) => {
          if (cancelled) return;
          const stockEvents = Array.isArray(json?.events) ? json.events : [];
          // Foreign tax withheld (negative totalReceived) — dividend events carry the
          // GROSS amount Fidelity reported, so this must be netted in for Total Return
          // and the Div TTM/Total columns below to reflect actual cash received.
          const taxEvents = Array.isArray(json?.foreignTax) ? json.foreignTax : [];
          const { events: bondEventsArr } = buildBondEvents(bondIncome);
          const allEvents = [...stockEvents, ...bondEventsArr, ...taxEvents];
          setDivEvents(allEvents);
          setIncomeState(json?.meta?.payDatesWarm === false || json?.meta?.payDateUncertainSkipped > 0 ? "partial" : "ready");
          const todayMs = Date.now();
          const ttmCutoff = new Date(todayMs - 365 * 86400000).toISOString().slice(0, 10);
          const map = {};
          for (const e of allEvents) {
            if (!e.ticker || !e.date) continue;
            const t = e.ticker;
            if (!map[t]) map[t] = { ttm: 0, total: 0 };
            map[t].total += e.totalReceived;
            if (e.date >= ttmCutoff) map[t].ttm += e.totalReceived;
          }
          setDivByTicker(map);
        };

        // Shared session cache between app views.
        const { cached, fresh } = fetchDividendsCached({
          auth,
          transactions: txs,
          bondIncome,
          todayISO: localTodayISO(),
        });
        if (cached) applyDivJson(cached);
        try {
          const divJson = await fresh;
          applyDivJson(divJson);
        } catch {
          if (!cancelled) setIncomeState(cached ? "partial" : "unavailable");
        }
      } catch (err) {
        if (cancelled) return;
        if (err.code === 401 && onAuthFail) {
          onAuthFail();
          return;
        }
        setError(err.message || "Failed to load performance data");
        setState("error");
      }
    })();

    return () => { cancelled = true; };
  }, [auth, marketDay]);

  // Asset-class filter options: intersection of PERF_ELIGIBLE_CLASSES and the
  // classes actually present in the (unfiltered) transactions.
  const assetClassOptions = useMemo(() => {
    const present = new Set(transactions.map((tx) => tx.assetClass).filter(Boolean));
    return [...present].filter((c) => PERF_ELIGIBLE_CLASSES.has(c)).sort();
  }, [transactions]);

  // Ticker filter options: tickers present after applying the already-selected
  // asset-class filter (asset class filter narrows ticker options, not vice versa).
  const tickerOptions = useMemo(() => {
    const base = assetClassFilter.size === 0
      ? transactions
      : transactions.filter((tx) => assetClassFilter.has(tx.assetClass));
    return [...new Set(base.map((tx) => tx.ticker?.toUpperCase()).filter(Boolean))].sort();
  }, [transactions, assetClassFilter]);

  // Include-filter semantics: empty set = everything included.
  const filteredTransactions = useMemo(
    () => scopedTransactions.filter(
      (tx) =>
        (assetClassFilter.size === 0 || assetClassFilter.has(tx.assetClass)) &&
        (tickerFilter.size === 0 || tickerFilter.has(tx.ticker?.toUpperCase()))
    ),
    [scopedTransactions, assetClassFilter, tickerFilter]
  );

  const filteredDivEvents = useMemo(
    () => divEvents.filter(
      (e) =>
        includesPerformanceTicker(e.ticker, dellExcluded) &&
        (assetClassFilter.size === 0 || assetClassFilter.has(e.assetClass)) &&
        (tickerFilter.size === 0 || tickerFilter.has(e.ticker?.toUpperCase?.() ?? e.ticker))
    ),
    [divEvents, assetClassFilter, tickerFilter, dellExcluded]
  );

  const filtersActive = assetClassFilter.size > 0 || tickerFilter.size > 0 || dellExcluded;
  // Never render a previous request's series alongside the new scope's cashflows.
  const perfReady = state === "done" && resolvedPerfTransactions === filteredTransactions;
  const perfLoading = state === "loading" || (state === "done" && !perfReady);

  // Committing a new Asset Class filter can orphan the current Ticker filter
  // (e.g. switch from "BRA Stocks" + ticker "BBSE3" to "Stocks" without
  // touching the ticker chip) — the AND-combined intersection would then be
  // permanently empty. Prune any tickers that no longer belong to the newly
  // selected asset classes at commit time.
  function commitAssetClassFilter(newSet) {
    setAssetClassFilter(newSet);
    setTickerFilter((prev) => {
      if (prev.size === 0) return prev;
      const allowed = new Set(
        transactions
          .filter((tx) => newSet.size === 0 || newSet.has(tx.assetClass))
          .map((tx) => tx.ticker?.toUpperCase())
          .filter(Boolean)
      );
      const pruned = new Set([...prev].filter((t) => allowed.has(t)));
      return pruned.size === prev.size ? prev : pruned;
    });
  }

  function clearFilters() {
    setAssetClassFilter(new Set());
    setTickerFilter(new Set());
    setIncludeDell(true);
  }

  function toggleDell() {
    const nextIncluded = dellExcluded;
    setIncludeDell(nextIncluded);
    // Relighting the toggle also restores Dell in an explicit ticker selection.
    if (nextIncluded && tickerFilter.size > 0 && !tickerFilter.has("DELL")) {
      setTickerFilter(new Set([...tickerFilter, "DELL"]));
    }
  }

  // Composition Evolution's own Asset Class/Ticker filter options — scoped to
  // COMPOSITION_CLASS_ORDER (excludes BRA Fixed Income, unlike the TWR
  // filter above which uses PERF_ELIGIBLE_CLASSES).
  const compAssetClassOptions = useMemo(() => {
    const present = new Set(transactions.map((tx) => tx.assetClass).filter(Boolean));
    return COMPOSITION_CLASS_ORDER.filter((c) => present.has(c));
  }, [transactions]);

  const compTickerOptions = useMemo(() => {
    const base = transactions.filter((tx) => COMPOSITION_CLASS_ORDER.includes(tx.assetClass));
    const scoped = compAssetClassFilter.size === 0
      ? base
      : base.filter((tx) => compAssetClassFilter.has(tx.assetClass));
    return [...new Set(scoped.map((tx) => tx.ticker?.toUpperCase()).filter(Boolean))].sort();
  }, [transactions, compAssetClassFilter]);

  const compFilteredTransactions = useMemo(
    () => scopedTransactions.filter(
      (tx) =>
        (compAssetClassFilter.size === 0 || compAssetClassFilter.has(tx.assetClass)) &&
        (compTickerFilter.size === 0 || compTickerFilter.has(tx.ticker?.toUpperCase()))
    ),
    [scopedTransactions, compAssetClassFilter, compTickerFilter]
  );

  const compFiltersActive = compAssetClassFilter.size > 0 || compTickerFilter.size > 0;

  function commitCompAssetClassFilter(newSet) {
    setCompAssetClassFilter(newSet);
    setCompTickerFilter((prev) => {
      if (prev.size === 0) return prev;
      const allowed = new Set(
        transactions
          .filter((tx) => newSet.size === 0 || newSet.has(tx.assetClass))
          .map((tx) => tx.ticker?.toUpperCase())
          .filter(Boolean)
      );
      const pruned = new Set([...prev].filter((t) => allowed.has(t)));
      return pruned.size === prev.size ? prev : pruned;
    });
  }

  function clearCompFilters() {
    setCompAssetClassFilter(new Set());
    setCompTickerFilter(new Set());
  }

  // ── Effect B: refetch the perf-history chart whenever the filtered
  // transaction set changes. Waits for Effect A to finish resolving
  // `transactions` (tracked via `transactionsLoaded`, not `transactions.length`
  // — an account with zero eligible transactions must still be able to reach
  // "done" state with the server's `no-eligible-transactions` empty message,
  // instead of leaving the spinner stuck on "loading" forever).
  //
  // Deliberately does NOT depend on `compFilteredTransactions` — this drives
  // `state`, which gates the rendering of every card on the page (Portfolio
  // Performance & Net Worth, Position Performance, Composition Evolution).
  // Composition Evolution's own Asset Class/Ticker filter is handled by
  // Effect C below, which never touches `state`, so toggling it only updates
  // that card's chart instead of flashing "loading" and collapsing everything.
  useEffect(() => {
    if (!transactionsLoaded) return;
    let cancelled = false;

    const applyPerfResponse = ({ dates, portfolio, portfolioUSD, dailyFactors, spy, meta: respMeta }) => {
      setResolvedPerfTransactions(filteredTransactions);
      setMeta(respMeta || null);
      if (!dates?.length) {
        setState("done");
        setRawData([]);
        return;
      }
      setRawData(
        dates.map((d, i) => ({
          date: d,
          portfolio: portfolio[i],
          dailyFactor: dailyFactors?.[i],
          usd: portfolioUSD?.[i] ?? null,
          spy: spy[i],
        }))
      );
      setState("done");
    };

    // Session-cache hit: hydrate synchronously, no spinner, no network.
    const sessionCache = performanceCache(auth, revision, marketDay);
    const perfKey = JSON.stringify(["perf", filteredTransactions]);
    const cachedPerf = sessionCache.get(perfKey);
    if (cachedPerf) {
      applyPerfResponse(cachedPerf);
      return () => { cancelled = true; };
    }

    setState("loading");
    setError(null);

    (async () => {
      try {
        const resp = await postPerfHistory(auth, {
          transactions: filteredTransactions,
        });

        if (cancelled) return;
        sessionCache.set(perfKey, resp);
        applyPerfResponse(resp);
      } catch (err) {
        if (cancelled) return;
        if (err.code === 401 && onAuthFail) {
          onAuthFail();
          return;
        }
        setError(err.message || "Failed to load performance data");
        setState("error");
      }
    })();

    return () => { cancelled = true; };
  }, [auth, revision, transactionsLoaded, filteredTransactions]);

  // ── Effect C: fetches the Composition Evolution series ONCE per full
  // portfolio load (deps: `transactions`, not the card's own filter state).
  // The response carries per-ticker series (`tickerValues`/`tickerClass`),
  // and the card's Asset Class/Ticker filter is applied client-side over
  // that data (see `filteredComposition` below) — so toggling the filter
  // never triggers a network request, fixing the 1-2s lag from when this
  // used to refetch on every filter change.
  useEffect(() => {
    if (!transactionsLoaded) return;
    let cancelled = false;

    const sessionCache = performanceCache(auth, revision, marketDay);
    const compKey = JSON.stringify(["comp", transactions]);
    const cachedComp = sessionCache.get(compKey);
    if (cachedComp) {
      setCompositionRaw(cachedComp);
      return () => { cancelled = true; };
    }

    (async () => {
      try {
        const { composition: compResp } = await postPerfHistory(auth, {
          transactions: [],
          allTransactions: transactions,
        });
        if (cancelled) return;
        const value =
          compResp && Array.isArray(compResp.dates)
            ? compResp
            : { dates: [], tickerValues: {}, tickerClass: {} };
        sessionCache.set(compKey, value);
        setCompositionRaw(value);
      } catch {
        // Silent — Composition Evolution simply keeps its last good series;
        // the shared error UI is owned by Effect B.
      }
    })();

    return () => { cancelled = true; };
  }, [auth, revision, transactionsLoaded, transactions]);

  // Fetch the total net-worth snapshot history once per mount (small blob,
  // silent failure — the card just shows its empty state).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch("/api/contributions-history?resource=networth-history");
        if (!res.ok) return;
        const d = await res.json();
        if (cancelled || !d.history || typeof d.history !== "object") return;
        const rows = Object.entries(d.history)
          .filter(([m, v]) => /^\d{4}-\d{2}$/.test(m) && v && isFinite(v.value))
          .map(([m, v]) => ({ month: m, value: v.value }))
          .sort((a, b) => (a.month < b.month ? -1 : 1));
        setNwHistory(rows);
      } catch {}
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  const hasUSD = rawData.some((d) => d.usd != null);

  // Use the same historical universe for values, cash flows and income.
  const pricedTransactions = useMemo(() => {
    const priced = new Set(meta?.coverage?.priced || []);
    const endDate = rawData.at(-1)?.date;
    return filteredTransactions.filter(t => PERF_ELIGIBLE_CLASSES.has(t.assetClass)
      && t.date <= endDate && priced.has(t.ticker?.toUpperCase()));
  }, [filteredTransactions, meta, rawData]);
  const incomeAvailable = incomeState === "ready" || incomeState === "partial";
  const { data: chartData, lastPortfolio, lastSpy, lastUSD, lastTotalReturn, netIncome } = useMemo(
    () => getWindowData(rawData, period, filteredDivEvents, pricedTransactions, incomeAvailable),
    [rawData, period, filteredDivEvents, pricedTransactions, incomeAvailable]
  );

  // pctMode decides between the USD-value chart and the %-return chart.
  // Forced true when the cached response predates portfolioUSD (old cache).
  const pctMode = comparing || showTotalReturn || !hasUSD;

  const priceMap = useMemo(() => {
    const map = {};
    for (const h of holdings || []) {
      if (!h.ticker) continue;
      const tk = h.ticker.toUpperCase();
      if (h.type !== "manual" && h.price != null) {
        map[tk] = {
          price: h.price,
          assetClass: h.assetClassOverride || h.assetClass || "Uncategorized",
        };
      } else if (h.manualMode === "qty_price" && h.manualPrice != null) {
        map[tk] = {
          price: h.manualPrice,
          assetClass: h.assetClassOverride || h.assetClass || "Uncategorized",
        };
      }
    }
    return map;
  }, [holdings]);

  // ── Analytics (Risk & Drawdown / Monthly Returns / Invested vs Growth) ──
  // Asset Class/Ticker scope comes from the page's global filter chips (they
  // feed filteredTransactions → rawData); the time window is per-card via
  // ANALYTICS_PERIODS. XIRR stays since-inception regardless of the window —
  // a money-weighted return over a partial window would need a synthetic
  // opening cashflow and reads like a different metric.
  const analyticsBase = useMemo(() => {
    if (rawData.length < 2) return null;
    const dates = rawData.map((d) => d.date);

    const eligibleTxs = pricedTransactions;
    const resolveFx = (tx) => {
      const rate = transactionRate(tx, fx.rates);
      return rate ? 1 / rate : null;
    };
    const invested = investedSeries(dates, eligibleTxs, resolveFx);
    const withIncome = portfolioWithIncomeSeries(
      dates, rawData.map((d) => d.usd), filteredDivEvents, eligibleTxs, localTodayISO()
    );
    const investedChart = rawData.map((d, i) => ({
      date: d.date,
      dateTs: Date.parse(d.date),
      usd: d.usd,
      invested: invested.skipped ? null : invested.series[i],
      usdWithDividends: incomeAvailable ? withIncome.series[i] : null,
    }));
    const lastUsd = [...rawData].reverse().find((d) => d.usd != null)?.usd ?? null;
    const xirrPct =
      lastUsd != null
        ? xirrFromTransactions(eligibleTxs, resolveFx, lastUsd, dates[dates.length - 1])
        : null;

    return {
      investedChart,
      investedSkipped: invested.skipped,
      incomeSkippedCurrency: withIncome.skippedCurrency,
      xirrPct,
      hasUsdSeries: lastUsd != null,
    };
  }, [rawData, pricedTransactions, filteredDivEvents, fx.rates, incomeAvailable]);

  const riskStats = useMemo(() => {
    const rows = sliceByPeriod(rawData, riskPeriod);
    if (rows.length < 2) return null;
    const dates = rows.map((d) => d.date);
    const twr = rows.map((d) => d.portfolio);
    const wealth = wealthFromTwr(twr);
    const rp = dailyReturns(wealth);
    const rb = dailyReturns(wealthFromTwr(rows.map((d) => d.spy)));
    const vol = annualizedVolatility(rp);
    const annReturn = cagr(dates, twr);
    return {
      vol,
      annReturn,
      sharpe: sharpeRatio(annReturn, vol),
      beta: betaVsBenchmark(rp, rb),
      mdd: maxDrawdown(dates, twr),
      underwater: underwaterSeries(dates, twr).map((p) => ({
        ...p,
        dateTs: Date.parse(p.date),
      })),
    };
  }, [rawData, riskPeriod]);

  const monthlyData = useMemo(() => {
    const rows = sliceByPeriod(rawData, monthlyPeriod);
    if (rows.length < 2) return { years: [], table: {} };
    return monthlyReturns(rows.map((d) => d.date), rows.map((d) => d.portfolio));
  }, [rawData, monthlyPeriod]);

  const investedWindow = useMemo(
    () => sliceByPeriod(analyticsBase?.investedChart || [], investedPeriod),
    [analyticsBase, investedPeriod]
  );

  const nwHistoryWindow = useMemo(() => {
    if (nwPeriod === "MAX" || !nwHistory.length) return nwHistory;
    const p = PERIODS.find((x) => x.label === nwPeriod);
    let cutoff = null;
    if (p?.ytd) cutoff = `${new Date().getFullYear()}-01`;
    else if (p && p.days !== Infinity) {
      cutoff = new Date(Date.now() - p.days * 86400000).toISOString().slice(0, 7);
    }
    return cutoff ? nwHistory.filter((r) => r.month >= cutoff) : nwHistory;
  }, [nwHistory, nwPeriod]);

  const uwXAxis = useMemo(
    () => computeXAxis(riskStats?.underwater || [], riskPeriod),
    [riskStats, riskPeriod]
  );
  const investedXAxis = useMemo(
    () => computeXAxis(investedWindow, investedPeriod),
    [investedWindow, investedPeriod]
  );

  const { rows: positionRows, unpricedPositions } = useMemo(() => {
    const transactions = scopedTransactions;
    if (!transactions.length) return [];
    // Position Performance's Bank Bonds Current Value matches SimpleFin
    // INDIVIDUALLY per bond (jul/2026): computeBankBondsMarketValue reads the
    // per-bond market value SimpleFin reported (bondMarketValues, descKey ->
    // value, recorded on the "US Bank Bonds" aggregated holding when a Bank
    // Bonds balance is synced), keyed by each position's descKey. A bond
    // SimpleFin didn't return falls back to its own cost (currentValue = cost,
    // gain/loss 0) rather than a proportional estimate. Cost still comes from
    // the transaction replay.
    const bankBondsHolding = (holdings || []).find((h) => h && h.id === BANK_BONDS_ID);
    const bondMarketValues =
      bankBondsHolding && bankBondsHolding.bondMarketValues && typeof bankBondsHolding.bondMarketValues === "object"
        ? bankBondsHolding.bondMarketValues
        : {};
    const bankBondsSnapshot = computeBankBondsMarketValue(transactions, bondMarketValues);
    const sorted = [...transactions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const positions = {};
    for (const tx of sorted) {
      const ticker = tx.ticker?.toUpperCase();
      if (!ticker) continue;
      if (!positions[ticker]) positions[ticker] = { totalQty: 0, totalCost: 0, noFx: false, assetClass: null, lastBuyDate: null, lastBuyNotes: null };
      const pos = positions[ticker];
      if (tx.assetClass) pos.assetClass = tx.assetClass;
      const qty = Number(tx.qty) || 0;
      let price = Number(tx.price) || 0;
      if (tx.side === "buy" && tx.currency === "BRL") {
        const fxRate = transactionRate(tx, fx.rates);
        if (!fxRate) pos.noFx = true;
        else price = price / fxRate;
      }
      if (tx.side === "buy") {
        pos.totalQty += qty;
        pos.totalCost += qty * price;
        if (!pos.lastBuyDate || tx.date > pos.lastBuyDate) {
          pos.lastBuyDate = tx.date;
          pos.lastBuyNotes = tx.notes || "";
        }
      } else if (tx.side === "sell") {
        const avgBefore = pos.totalQty > 0 ? pos.totalCost / pos.totalQty : 0;
        pos.totalQty -= qty;
        pos.totalCost -= avgBefore * qty;
        if (pos.totalQty < 0.0001) { pos.totalQty = 0; pos.totalCost = 0; pos.noFx = false; }
      }
    }
    const rows = [];
    for (const [ticker, pos] of Object.entries(positions)) {
      if (pos.totalQty < 0.0001) continue;
      if (pos.noFx) continue;
      const assetClass = pos.assetClass || "Uncategorized";

      const divData = divByTicker[ticker] ?? null;
      const divTtm = divData ? divData.ttm : null;
      const totalDiv = divData ? divData.total : null;

      if (assetClass === "Bank Bonds") {
        const bb = bankBondsSnapshot.byTicker[ticker];
        if (!bb) continue;
        const { avgCost, totalCost, currentValue } = bb;
        // Current Value is SimpleFin's per-bond market value when reported,
        // else this bond's own cost (Gain/Loss 0) — computeBankBondsMarketValue
        // resolves that per position. No proportional distribution, no
        // accrued-interest projection.
        const totalValue = currentValue;
        const totalGainLoss = totalValue - totalCost;
        const gainLossPct = totalCost > 0 ? (totalValue / totalCost - 1) * 100 : null;
        const yoc = divTtm != null && totalCost > 0 ? (divTtm / totalCost) * 100 : null;
        rows.push({ ticker, assetClass, source: bb.marketValueSource, qty: bb.qty, avgCost, currentPrice: null, totalCost, totalValue, totalGainLoss, gainLossPct, divTtm, totalDiv, yoc });
        continue;
      }

      const entry = priceMap[ticker];
      const currentPrice = entry?.price;
      if (!(currentPrice > 0)) continue;
      const avgCost = pos.totalCost / pos.totalQty;
      const totalCost = avgCost * pos.totalQty;
      const totalValue = currentPrice * pos.totalQty;
      const totalGainLoss = totalValue - totalCost;
      const gainLossPct = avgCost > 0 ? (currentPrice / avgCost - 1) * 100 : null;
      const yoc = divTtm != null && totalCost > 0 ? (divTtm / totalCost) * 100 : null;
      rows.push({ ticker, assetClass, qty: pos.totalQty, avgCost, currentPrice, totalCost, totalValue, totalGainLoss, gainLossPct, divTtm, totalDiv, yoc });
    }

    // Safety net: computeBankBondsPrincipal is ticker-agnostic (sums every
    // Bank Bonds buy/sell into one accumulator, so it can't be thrown off by
    // an unresolved redemption ticker) and is the same value that feeds the
    // Holdings tab's aggregated "US Bank Bonds" holding - the canonical
    // reference total. If the per-ticker rows above sum to something
    // meaningfully different, some redemption didn't match a known purchase
    // (e.g. a manually-entered bond, or a description Fidelity/SimpleFin
    // formatted unexpectedly). No second correction layer - just surface it.
    const bbRowsCostSum = rows
      .filter((r) => r.assetClass === "Bank Bonds")
      .reduce((s, r) => s + r.totalCost, 0);
    if (bbRowsCostSum > 0 || transactions.some((tx) => tx?.assetClass === "Bank Bonds")) {
      const canonical = computeBankBondsPrincipal(transactions);
      const diff = bbRowsCostSum - canonical;
      if (Math.abs(diff) > 0.01) {
        console.warn("Bank bond detail does not match the ledger.");
      }
    }

    const shown = new Set(rows.map(row => row.ticker));
    const unpricedPositions = Object.keys(positions).filter(ticker =>
      positions[ticker].totalQty >= 0.0001 && !shown.has(ticker));
    return { rows, unpricedPositions };
  }, [scopedTransactions, priceMap, divByTicker, holdings, fx.rates]);

  const xAxis = useMemo(() => computeXAxis(chartData, period), [chartData, period]);

  // Applies the Composition Evolution card's own Asset Class/Ticker filter
  // client-side: sums `tickerValues` (from Effect C, the full-portfolio
  // per-ticker series) into per-class totals, including only tickers that
  // pass the filter. Instant — no network request involved.
  const filteredComposition = useMemo(() => {
    const { dates, tickerValues, tickerClass } = compositionRaw;
    if (!dates?.length) return { dates: [], classValues: {} };
    const includedTickers = Object.keys(tickerClass).filter(
      (t) =>
        includesPerformanceTicker(t, dellExcluded) &&
        (compAssetClassFilter.size === 0 || compAssetClassFilter.has(tickerClass[t])) &&
        (compTickerFilter.size === 0 || compTickerFilter.has(t))
    );
    const classValues = {};
    for (const t of includedTickers) {
      const cls = tickerClass[t];
      const vals = tickerValues[t] || [];
      if (!classValues[cls]) classValues[cls] = dates.map(() => 0);
      classValues[cls] = classValues[cls].map((v, i) => v + (vals[i] || 0));
    }
    return { dates, classValues };
  }, [compositionRaw, compAssetClassFilter, compTickerFilter, dellExcluded]);

  // Overlays a client-computed Bank Bonds value series (accrued-interest
  // projection, same helper used by Position Performance above) onto
  // filteredComposition — the backend's own "Bank Bonds" ticker values are
  // naturally all-zero since CUSIPs have no candle source.
  const mergedComposition = useMemo(() => {
    const dates = filteredComposition.dates || [];
    if (!dates.length) return { dates: [], classValues: {} };
    const classValues = { ...filteredComposition.classValues };
    if (compFilteredTransactions.some((tx) => tx.assetClass === "Bank Bonds")) {
      classValues["Bank Bonds"] = dates.map((d) => computeBankBondsValueAt(compFilteredTransactions, d).total);
    }
    return { dates, classValues };
  }, [filteredComposition, compFilteredTransactions]);

  // Same Asset Class/Ticker filter as `filteredComposition`, but kept at
  // per-ticker granularity (no aggregation) — feeds the Composition
  // Evolution card's "Ticker" view.
  const filteredTickerComposition = useMemo(() => {
    const { dates, tickerValues, tickerClass } = compositionRaw;
    if (!dates?.length) return { dates: [], tickerValues: {}, tickerClass: {} };
    const includedTickers = Object.keys(tickerClass).filter(
      (t) =>
        includesPerformanceTicker(t, dellExcluded) &&
        (compAssetClassFilter.size === 0 || compAssetClassFilter.has(tickerClass[t])) &&
        (compTickerFilter.size === 0 || compTickerFilter.has(t))
    );
    const outValues = {};
    const outClass = {};
    for (const t of includedTickers) {
      outValues[t] = tickerValues[t] || [];
      outClass[t] = tickerClass[t];
    }
    return { dates, tickerValues: outValues, tickerClass: outClass };
  }, [compositionRaw, compAssetClassFilter, compTickerFilter, dellExcluded]);

  // Overlays client-computed Bank Bonds values per CUSIP (via
  // computeBankBondsValueAt's `byTicker` breakdown) onto the per-ticker
  // series — CUSIPs have no candle source so the backend reports them as 0.
  // Field is named `classValues` (not `tickerValues`) so it matches the
  // `{ dates, classValues }` shape `getCompositionWindow` expects — here the
  // keys happen to be ticker symbols instead of asset class names.
  const mergedTickerComposition = useMemo(() => {
    const dates = filteredTickerComposition.dates || [];
    if (!dates.length) return { dates: [], classValues: {} };
    const classValues = { ...filteredTickerComposition.tickerValues };
    // listBankBondsTickers resolves redemption placeholder tickers (SimpleFin
    // description text) back to the real CUSIP when a matching buy is known,
    // so a matured/redeemed bond keeps a single decaying-to-zero line instead
    // of a separate phantom line keyed by the redemption's raw text.
    const bbTickers = listBankBondsTickers(compFilteredTransactions);
    if (bbTickers.size) {
      const perDate = dates.map((d) => computeBankBondsValueAt(compFilteredTransactions, d).byTicker);
      for (const t of bbTickers) {
        classValues[t] = perDate.map((byTicker) => byTicker[t]?.totalValue ?? 0);
      }
    }
    return { dates, classValues };
  }, [filteredTickerComposition, compFilteredTransactions]);

  const comparisonReturn = showTotalReturn ? lastTotalReturn : lastPortfolio;
  const alpha =
    comparisonReturn != null && lastSpy != null
      ? +(comparisonReturn - lastSpy).toFixed(2)
      : null;

  const lastDate = rawData.length > 0 ? rawData[rawData.length - 1].date : null;

  // Shared card header button style (matches Rebalance Suggestions in Holdings tab).
  function cardHeaderStyle(open) {
    return {
      width: "100%",
      background: T.card,
      border: `1px solid ${T.borderSoft}`,
      borderRadius: open ? "4px 4px 0 0" : 4,
      padding: "14px 16px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      color: T.text,
      cursor: "pointer",
    };
  }

  const cardBodyStyle = {
    background: T.card,
    border: `1px solid ${T.borderSoft}`,
    borderTop: "none",
    borderRadius: "0 0 4px 4px",
    padding: 20,
    marginTop: -1,
  };

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* Portfolio Performance & Net Worth card */}
      <section>
        <button
          onClick={() => setPerfCardOpen((o) => !o)}
          style={cardHeaderStyle(perfCardOpen)}
        >
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontFamily: FONT_MONO,
              fontSize: 11,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: T.gold,
            }}
          >
            <TrendingUp size={14} strokeWidth={2} />
            Performance of priced positions
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {perfLoading && (
              <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: T.textFaint, letterSpacing: "0.06em" }}>
                Loading…
              </span>
            )}
            <ChevronDown
              size={16}
              style={{
                color: T.textDim,
                transform: perfCardOpen ? "rotate(180deg)" : "none",
                transition: "transform 0.2s",
              }}
            />
          </div>
        </button>

        {perfCardOpen && (
          <div style={cardBodyStyle}>
            {perfLoading && (
              <div
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 13,
                  color: T.textDim,
                  padding: "32px 0",
                  textAlign: "center",
                }}
              >
                Loading performance data…
              </div>
            )}

            {state === "error" && (
              <div
                style={{
                  background: T.cardElev,
                  border: `1px solid ${T.red}44`,
                  borderRadius: 4,
                  padding: "16px 20px",
                  fontFamily: FONT_MONO,
                  fontSize: 13,
                  color: T.red,
                }}
              >
                {error}
              </div>
            )}

            {/* Asset Class / Ticker filter chips — own line, above the period
                selector. Rendered whenever there is anything to filter,
                regardless of whether the current filter combination happens
                to produce zero results, so a "Clear filters" affordance is
                always reachable and the user is never stuck staring at the
                empty state with no way to recover without switching tabs. */}
            {transactionsLoaded && assetClassOptions.length > 0 && (
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginBottom: 12,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <FilterChip
                  label="Asset Class"
                  options={assetClassOptions}
                  committed={assetClassFilter}
                  onCommit={commitAssetClassFilter}
                />
                <FilterChip
                  label="Ticker"
                  options={tickerOptions}
                  committed={tickerFilter}
                  onCommit={setTickerFilter}
                />
                <button
                  type="button"
                  aria-label="Include DELL in all Performance cards"
                  aria-pressed={!dellExcluded}
                  onClick={toggleDell}
                  title="Include or exclude DELL across all Performance cards"
                  style={{
                    background: !dellExcluded ? T.gold : T.cardElev,
                    border: `1px solid ${!dellExcluded ? T.gold : T.border}`,
                    borderRadius: 4,
                    color: !dellExcluded ? T.bg : T.textDim,
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    padding: "5px 10px",
                    cursor: "pointer",
                  }}
                >
                  {dellExcluded ? "DELL: Off" : "DELL: On"}
                </button>
                {dellExcluded && (
                  <span role="status" style={{ fontFamily: FONT_MONO, fontSize: 10, color: T.textDim }}>
                    DELL excluded from all cards
                  </span>
                )}
                {filtersActive && (
                  <button
                    onClick={clearFilters}
                    style={{
                      background: "transparent",
                      border: `1px solid ${T.border}`,
                      borderRadius: 4,
                      color: T.textDim,
                      fontFamily: FONT_MONO,
                      fontSize: 11,
                      letterSpacing: "0.04em",
                      padding: "5px 10px",
                      cursor: "pointer",
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}

            {perfReady && meta?.coverage && (
              <div style={{ color: T.textDim, fontSize: 12, marginBottom: 14, lineHeight: 1.65 }}>
                {meta.coverage.priced.length} of {meta.coverage.total} tickers priced in this history
                {lastDate && ` through ${fmtDateLabel(lastDate)}`}.
                {!!meta.coverage.missing.length && <span style={{ color: T.gold }}>
                  {" "}Missing price or FX on some dates for {meta.coverage.missing.join(", ")}.
                </span>}
                {!!meta.coverage.carried.length && <span>
                  {" "}Prior close or FX used for {meta.coverage.carried.join(", ")}.
                </span>}
                <InfoHelp title="Price coverage">
                  The chart covers available historical positions only. The full portfolio, including cash and
                  manual balances, is in Holdings. Monthly snapshots are in Total Net Worth History.
                  Trades use the execution FX rate or Frankfurter’s same-day USD/BRL reference.
                </InfoHelp>
                {fx.missing.length > 0 && <div role="status" style={{ color: T.gold }}>
                  {fx.loading ? "Loading historical FX…" : <>
                    FX pending on {fx.missing.length} trade date{fx.missing.length === 1 ? "" : "s"}.
                    {!!analyticsBase?.investedSkipped && " Invested and trade XIRR are pending."}
                    <button type="button" onClick={fx.retry} style={{ marginLeft: 8 }}>Retry FX</button>
                  </>}
                </div>}
                {incomeState !== "ready" && <div role="status">Income data {incomeState}.</div>}
              </div>
            )}

            {perfReady && rawData.length === 0 && (
              <div
                style={{
                  background: T.cardElev,
                  borderRadius: 4,
                  padding: "20px 24px",
                  fontFamily: FONT_MONO,
                  fontSize: 13,
                  color: T.textDim,
                }}
              >
                {filtersActive && meta?.reason === "no-eligible-transactions"
                  ? "No transactions match the selected filters."
                  : meta?.reason === "no-eligible-transactions"
                  ? "No transactions in eligible asset classes (Stocks, BRA Stocks, Alternative, Real Estate, Bonds, Bank Bonds, BRA Fixed Income, Unallocated USD)."
                  : meta?.reason === "no-priced-days"
                  ? "Could not fetch enough historical price data to build a chart."
                  : "No performance data available."}
              </div>
            )}

            {perfReady && rawData.length > 0 && (
              <>
                {/* Period selector + toggles */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 20,
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                    {PERIODS.map(({ label }) => {
                      const active = period === label;
                      return (
                        <button
                          key={label}
                          onClick={() => setPeriod(label)}
                          style={{
                            fontFamily: FONT_MONO,
                            fontSize: 11,
                            letterSpacing: "0.08em",
                            padding: "5px 12px",
                            border: `1px solid ${active ? T.gold : T.border}`,
                            borderRadius: 4,
                            background: active ? T.gold : T.cardElev,
                            color: active ? T.bg : T.textDim,
                            cursor: "pointer",
                            transition: "color 0.15s, background 0.15s, border-color 0.15s",
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      aria-pressed={showTotalReturn}
                      onClick={() => setShowTotalReturn(v => !v)}
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 11,
                        letterSpacing: "0.08em",
                        padding: "5px 12px",
                        border: `1px solid ${showTotalReturn ? T.green + "66" : T.border}`,
                        borderRadius: 3,
                        background: showTotalReturn ? T.green + "18" : "transparent",
                        color: showTotalReturn ? T.green : T.textDim,
                        cursor: "pointer",
                        transition: "color 0.15s, background 0.15s, border-color 0.15s",
                      }}
                    >
                      Include net income
                    </button>
                    <button
                      aria-pressed={comparing}
                      onClick={() => setComparing(c => !c)}
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 11,
                        letterSpacing: "0.08em",
                        padding: "5px 12px",
                        border: `1px solid ${comparing ? T.orange + "66" : T.border}`,
                        borderRadius: 3,
                        background: comparing ? T.orange + "18" : "transparent",
                        color: comparing ? T.orange : T.textDim,
                        cursor: "pointer",
                        transition: "color 0.15s, background 0.15s, border-color 0.15s",
                      }}
                    >
                      Compare vs SPY
                    </button>
                  </div>
                </div>

                <div className="kpi-grid">
                  <KpiCard
                    label="Priced positions"
                    value={valuesHidden ? "$ ••••" : fmtUSD(lastUSD)}
                    color={T.text}
                  />
                  <KpiCard
                    label={`Price return ${period}`}
                    value={fmt(lastPortfolio)}
                    color={kpiColor(lastPortfolio)}
                  />
                  {(!comparing || showTotalReturn) && <KpiCard
                    label={`Net income ${period}`}
                    value={valuesHidden ? "$ ••••" : fmtPrice(netIncome)}
                    color={kpiColor(netIncome)}
                  />}
                  {showTotalReturn && (
                    <KpiCard
                      label={`With income ${period}`}
                      value={fmt(lastTotalReturn)}
                      color={kpiColor(lastTotalReturn)}
                    />
                  )}
                  {comparing && (
                    <>
                      <KpiCard
                        label={`SPY ${period}`}
                        value={fmt(lastSpy)}
                        color={kpiColor(lastSpy)}
                      />
                      <KpiCard
                        label="Difference (pp)"
                        value={alpha == null ? "—" : fmt(alpha).replace("%", "")}
                        color={kpiColor(alpha)}
                      />
                    </>
                  )}
                </div>

                {comparing && showTotalReturn && <p className="helper">
                  Difference uses portfolio return with net income minus SPY price return. SPY dividends are excluded.
                </p>}
                {/* Chart */}
                <div
                  style={{
                    background: T.cardElev,
                    border: `1px solid ${T.borderSoft}`,
                    borderRadius: 4,
                    padding: "20px 8px 8px",
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: 10,
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      color: T.textDim,
                      marginBottom: 8,
                      paddingLeft: 8,
                    }}
                  >
                    {chartTitle(pctMode, comparing, showTotalReturn)}
                  </div>
                  <ResponsiveContainer width="100%" height={320}>
                    <LineChart data={chartData} margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                      <XAxis
                        dataKey="dateTs"
                        type="number"
                        scale="time"
                        domain={["dataMin", "dataMax"]}
                        ticks={xAxis.ticks}
                        tickFormatter={xAxis.tickFormatter}
                        tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                        tickLine={false}
                        axisLine={{ stroke: T.border }}
                        angle={-45}
                        textAnchor="end"
                        height={60}
                      />
                      {pctMode ? (
                        <YAxis
                          tickFormatter={(v) => `${v > 0 ? "+" : ""}${v.toFixed(0)}%`}
                          tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                          tickLine={false}
                          axisLine={false}
                          width={52}
                        />
                      ) : (
                        <YAxis
                          tickFormatter={valuesHidden ? () => "" : fmtUSDAxis}
                          tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                          tickLine={false}
                          axisLine={false}
                          width={valuesHidden ? 16 : 64}
                        />
                      )}
                      <Tooltip content={(props) => <CustomTooltip {...props} valuesHidden={valuesHidden} />} />
                      {pctMode && (
                        <Legend
                          wrapperStyle={{
                            fontFamily: FONT_MONO,
                            fontSize: 11,
                            paddingTop: 8,
                            color: T.textDim,
                          }}
                        />
                      )}
                      {pctMode ? (
                        <>
                          <Line
                            type="monotone"
                            dataKey="portfolio"
                            name="Price return"
                            stroke={T.blue}
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 4, fill: T.blue }}
                          />
                          {showTotalReturn && (
                            <Line
                              type="monotone"
                              dataKey="totalReturn"
                              name="With net income"
                              stroke={T.green}
                              strokeWidth={2}
                              dot={false}
                              activeDot={{ r: 4, fill: T.green }}
                            />
                          )}
                          {comparing && (
                            <Line
                              type="monotone"
                              dataKey="spy"
                              name="SPY price"
                              stroke={T.orange}
                              strokeWidth={2}
                              dot={false}
                              activeDot={{ r: 4, fill: T.orange }}
                            />
                          )}
                        </>
                      ) : (
                        <Line
                          type="monotone"
                          dataKey="usd"
                          name="Priced positions"
                          stroke={T.blue}
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 4, fill: T.blue }}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {showTotalReturn && incomeAvailable && lastTotalReturn == null &&
                  <div role="status" style={{ color: T.gold, fontSize: 12 }}>Return unavailable for income received without an opening balance.</div>}
                <InfoHelp title="How returns are calculated">
                  Price return marks the previous close’s positions at each new close, including positions
                  sold that day. Trades affect the next day’s exposure. Execution differences and fees
                  enter trade XIRR only. SPY tracks price only. Include net income adds the portfolio’s net receipts to the comparison.
                  Net income counts received USD dividends and interest less withholding for priced
                  tickers after the window’s first close. The income return adds each day’s net receipts
                  divided by the previous closing value to that day’s price return, then compounds daily.
                </InfoHelp>
              </>
            )}
          </div>
        )}
      </section>

      {perfReady && (positionRows.length > 0 || unpricedPositions.length > 0) && (
        <div style={{ fontSize: 12, color: T.textDim, marginTop: 20 }}>
          Live positions · {positionRows.length} of {positionRows.length + unpricedPositions.length} valued.
          {!!unpricedPositions.length && <span style={{ color: T.gold }}> Pending price or FX for {unpricedPositions.join(", ")}.</span>}
        </div>
      )}
      {/* Position Performance card */}
      {perfReady && positionRows.length > 0 && (
        <PositionPerformanceTable
          rows={positionRows}
          valuesHidden={valuesHidden}
          open={posTableOpen}
          onToggle={() => setPosTableOpen((v) => !v)}
        />
      )}

      {/* Composition Evolution card */}
      {perfReady && transactionsLoaded && (
        <CompositionCard
          mergedComposition={mergedComposition}
          mergedTickerComposition={mergedTickerComposition}
          valuesHidden={valuesHidden}
          assetClassOptions={compAssetClassOptions}
          assetClassFilter={compAssetClassFilter}
          onCommitAssetClassFilter={commitCompAssetClassFilter}
          tickerOptions={compTickerOptions}
          tickerFilter={compTickerFilter}
          onCommitTickerFilter={setCompTickerFilter}
          filtersActive={compFiltersActive}
          onClearFilters={clearCompFilters}
        />
      )}

      {/* Risk & Drawdown card — Asset Class/Ticker scope from the global chips; time window per-card */}
      {perfReady && analyticsBase && (
        <section style={{ marginTop: 28 }}>
          <button onClick={() => setRiskOpen((o) => !o)} style={cardHeaderStyle(riskOpen)}>
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: T.gold }}>
              <Activity size={14} strokeWidth={2} />
              Risk &amp; Drawdown
            </span>
            <ChevronDown size={16} style={{ color: T.textDim, transform: riskOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
          </button>
          {riskOpen && (
            <div style={cardBodyStyle}>
              <PeriodPills value={riskPeriod} onChange={setRiskPeriod} />
              {!riskStats ? (
                <div style={{ background: T.cardElev, borderRadius: 4, padding: "20px 24px", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                  Not enough data in this window.
                </div>
              ) : (
                <>
              <div className="kpi-grid" style={{marginBottom:16}}>
                <KpiCard
                  label="Trade XIRR (all time)"
                  value={fmt(analyticsBase.xirrPct)}
                  color={kpiColor(analyticsBase.xirrPct)}
                />
                <KpiCard
                  label="CAGR (TWR)"
                  value={fmt(riskStats.annReturn)}
                  color={kpiColor(riskStats.annReturn)}
                />
                <KpiCard
                  label="Volatility (Ann.)"
                  value={riskStats.vol == null ? "—" : `${riskStats.vol.toFixed(1)}%`}
                  color={T.text}
                />
                <KpiCard
                  label="Sharpe (rf=0)"
                  value={riskStats.sharpe == null ? "—" : riskStats.sharpe.toFixed(2)}
                  color={kpiColor(riskStats.sharpe)}
                />
                <KpiCard
                  label="Beta vs SPY"
                  value={riskStats.beta == null ? "—" : riskStats.beta.toFixed(2)}
                  color={T.text}
                />
                <KpiCard
                  label="Max Drawdown"
                  value={riskStats.mdd ? `${riskStats.mdd.ddPct.toFixed(1)}%` : "—"}
                  color={T.red}
                />
              </div>
              {riskStats.mdd && riskStats.mdd.ddPct < 0 && (
                <div style={{ fontFamily: FONT_MONO, fontSize: 10, color: T.textFaint, marginBottom: 16, letterSpacing: "0.04em" }}>
                  Deepest drawdown: {fmtDateLabel(riskStats.mdd.peakDate)} → {fmtDateLabel(riskStats.mdd.troughDate)}
                </div>
              )}
              <div style={{ background: T.cardElev, border: `1px solid ${T.borderSoft}`, borderRadius: 4, padding: "20px 8px 8px" }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.16em", textTransform: "uppercase", color: T.textDim, marginBottom: 8, paddingLeft: 8 }}>
                  Underwater — % Below Peak
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={riskStats.underwater} margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                    <XAxis
                      dataKey="dateTs"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      ticks={uwXAxis.ticks}
                      tickFormatter={uwXAxis.tickFormatter}
                      tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                      tickLine={false}
                      axisLine={{ stroke: T.border }}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      tickFormatter={(v) => `${v.toFixed(0)}%`}
                      tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <Tooltip
                      content={({ active, payload }) =>
                        active && payload?.length ? (
                          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 4, padding: "8px 12px", fontFamily: FONT_MONO, fontSize: 11, color: T.text }}>
                            <div style={{ color: T.textDim, marginBottom: 4 }}>{fmtDateLabel(payload[0].payload.date)}</div>
                            <div style={{ color: T.red }}>{payload[0].payload.dd.toFixed(2)}% below peak</div>
                          </div>
                        ) : null
                      }
                    />
                    <Area type="monotone" dataKey="dd" name="Drawdown" stroke={T.red} strokeWidth={1.5} fill={T.red + "33"} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <InfoHelp title="Risk & Drawdown">
                Metrics over the selected window, from the daily TWR series (same asset universe
                as the chart above — the Asset Class/Ticker chips up top apply here too).
                Trade XIRR annualizes buys, sales, fees and the last priced position value since inception.
                It excludes separate income, deposits and withdrawals. BRL trades use the execution rate
                or Frankfurter’s date-specific reference. Missing FX leaves XIRR pending.
              </InfoHelp>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Monthly Returns heatmap card */}
      {perfReady && rawData.length > 1 && (
        <section style={{ marginTop: 28 }}>
          <button onClick={() => setMonthlyOpen((o) => !o)} style={cardHeaderStyle(monthlyOpen)}>
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: T.gold }}>
              <Calendar size={14} strokeWidth={2} />
              Monthly Returns
            </span>
            <ChevronDown size={16} style={{ color: T.textDim, transform: monthlyOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
          </button>
          {monthlyOpen && (
            <div style={cardBodyStyle}>
              <PeriodPills value={monthlyPeriod} onChange={setMonthlyPeriod} />
              {monthlyData.years.length === 0 ? (
                <div style={{ background: T.cardElev, borderRadius: 4, padding: "20px 24px", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                  Not enough data in this window.
                </div>
              ) : (
                <>
              <ScrollHintTable>
                <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textDim, padding: "6px 10px", textAlign: "left", borderBottom: `1px solid ${T.border}` }}>
                        Year
                      </th>
                      {MONTH_LABELS.map((m) => (
                        <th key={m} style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: T.textDim, padding: "6px 6px", textAlign: "right", borderBottom: `1px solid ${T.border}` }}>
                          {m}
                        </th>
                      ))}
                      <th style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: T.gold, padding: "6px 10px", textAlign: "right", borderBottom: `1px solid ${T.border}` }}>
                        YTD
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyData.years.map((y) => {
                      const row = monthlyData.table[y] || {};
                      return (
                        <tr key={y}>
                          <td style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.text, padding: "6px 10px", borderBottom: `1px solid ${T.borderSoft}` }}>
                            {y}
                          </td>
                          {MONTH_LABELS.map((_, i) => {
                            const r = row[i + 1];
                            return (
                              <td
                                key={i}
                                style={{ fontFamily: FONT_MONO, fontSize: 10, color: T.text, padding: "6px 6px", textAlign: "right", background: heatColor(r), borderBottom: `1px solid ${T.borderSoft}` }}
                              >
                                {r == null ? "" : r.toFixed(1)}
                              </td>
                            );
                          })}
                          <td style={{ fontFamily: FONT_MONO, fontSize: 11, fontWeight: 700, color: kpiColor(row.ytd), padding: "6px 10px", textAlign: "right", borderBottom: `1px solid ${T.borderSoft}` }}>
                            {row.ytd == null ? "—" : `${row.ytd > 0 ? "+" : ""}${row.ytd.toFixed(1)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollHintTable>
              <InfoHelp title="Monthly Returns">
                TWR % per calendar month over the selected window. The first month shown may be partial.
                YTD compounds only the months visible in the window.
              </InfoHelp>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Invested vs Growth card */}
      {perfReady && analyticsBase && analyticsBase.hasUsdSeries && (
        <section style={{ marginTop: 28 }}>
          <button onClick={() => setInvestedOpen((o) => !o)} style={cardHeaderStyle(investedOpen)}>
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: T.gold }}>
              <Wallet size={14} strokeWidth={2} />
              Invested vs Growth
            </span>
            <ChevronDown size={16} style={{ color: T.textDim, transform: investedOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
          </button>
          {investedOpen && (
            <div style={cardBodyStyle}>
              {!!analyticsBase.investedSkipped &&
                <div role="status" style={{ color: T.gold, fontSize: 12 }}>Invested is pending historical FX.</div>}
              <PeriodPills value={investedPeriod} onChange={setInvestedPeriod} />
              <div style={{ background: T.cardElev, border: `1px solid ${T.borderSoft}`, borderRadius: 4, padding: "20px 8px 8px" }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: "0.16em", textTransform: "uppercase", color: T.textDim, marginBottom: 8, paddingLeft: 8 }}>
                  Portfolio Value vs Capital Invested
                </div>
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={investedWindow} margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                    <XAxis
                      dataKey="dateTs"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      ticks={investedXAxis.ticks}
                      tickFormatter={investedXAxis.tickFormatter}
                      tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                      tickLine={false}
                      axisLine={{ stroke: T.border }}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      tickFormatter={valuesHidden ? () => "" : fmtUSDAxis}
                      tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                      tickLine={false}
                      axisLine={false}
                      width={valuesHidden ? 16 : 64}
                    />
                    <Tooltip
                      content={({ active, payload }) =>
                        active && payload?.length && !valuesHidden ? (
                          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 4, padding: "8px 12px", fontFamily: FONT_MONO, fontSize: 11, color: T.text, maxWidth: "min(260px, calc(100vw - 48px))", overflowWrap: "anywhere" }}>
                            <div style={{ color: T.textDim, marginBottom: 4 }}>
                              {fmtDateLabel(new Date(payload[0].payload.dateTs).toISOString().slice(0, 10))}
                            </div>
                            <div style={{ color: T.blue }}>Value: {fmtUSD(payload[0].payload.usd)}</div>
                            <div style={{ color: T.gold }}>Invested: {fmtUSD(payload[0].payload.invested)}</div>
                            <div style={{ color: T.green }}>Value + Income: {fmtUSD(payload[0].payload.usdWithDividends)}</div>
                            {payload[0].payload.invested != null && <>
                            <div style={{ color: kpiColor((payload[0].payload.usd ?? 0) - (payload[0].payload.invested ?? 0)) }}>
                              Gain: {fmtUSD((payload[0].payload.usd ?? 0) - (payload[0].payload.invested ?? 0))}
                            </div>
                            <div style={{ color: kpiColor(payload[0].payload.usdWithDividends == null ? null : payload[0].payload.usdWithDividends - payload[0].payload.invested) }}>
                              Total Gain: {fmtUSD(payload[0].payload.usdWithDividends == null ? null : payload[0].payload.usdWithDividends - payload[0].payload.invested)}
                            </div>
                            </>}
                          </div>
                        ) : null
                      }
                    />
                    <Legend wrapperStyle={{ fontFamily: FONT_MONO, fontSize: 11, paddingTop: 8, color: T.textDim }} />
                    <Area type="monotone" dataKey="usd" name="Portfolio Value" stroke={T.blue} strokeWidth={2} fill={T.blue + "22"} dot={false} />
                    <Line type="monotone" dataKey="invested" name="Capital Invested" stroke={T.gold} strokeWidth={2} strokeDasharray="6 3" dot={false} />
                    <Line type="monotone" dataKey="usdWithDividends" name="Value + Income" stroke={T.green} strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <InfoHelp title="Invested vs Growth">
                Portfolio Value minus Capital Invested is market gain (net of sells).
                Invested and received income are cumulative since inception even in shorter windows.
                Value + Income includes available USD dividends and received bond
                interest, net of withholding tax, as nominal income without reinvestment.
                {analyticsBase.incomeSkippedCurrency > 0 &&
                  ` ${analyticsBase.incomeSkippedCurrency} income event${analyticsBase.incomeSkippedCurrency !== 1 ? "s" : ""} skipped (currency is not USD).`}
                {analyticsBase.investedSkipped > 0 &&
                  ` ${analyticsBase.investedSkipped} BRL transaction${analyticsBase.investedSkipped !== 1 ? "s" : ""} pending historical FX.`}
              </InfoHelp>
            </div>
          )}
        </section>
      )}

      {/* Total Net Worth History card — monthly snapshots incl. Cash/BRA FI */}
      <section style={{ marginTop: 28 }}>
        <button onClick={() => setNwHistOpen((o) => !o)} style={cardHeaderStyle(nwHistOpen)}>
          <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: T.gold }}>
            <PiggyBank size={14} strokeWidth={2} />
            Total Net Worth History
          </span>
          <ChevronDown size={16} style={{ color: T.textDim, transform: nwHistOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
        </button>
        {nwHistOpen && (
          <div style={cardBodyStyle}>
            {!dellExcluded && nwHistory.length > 0 && <PeriodPills value={nwPeriod} onChange={setNwPeriod} />}
            {dellExcluded ? (
              <div style={{ background: T.cardElev, borderRadius: 4, padding: "20px 24px", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                History unavailable with DELL off. <InfoHelp title="DELL and net worth history">Monthly snapshots store total net worth without a ticker breakdown. Turn DELL on to view the original totals.</InfoHelp>
              </div>
            ) : nwHistory.length === 0 ? (
              <div style={{ background: T.cardElev, borderRadius: 4, padding: "20px 24px", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                No snapshots yet. <InfoHelp title="Net worth snapshots">Your total net worth includes Cash, Unallocated and BRA Fixed Income. Only complete valuations update the monthly snapshot. History builds from now on.</InfoHelp>
              </div>
            ) : (
              <>
                <div style={{ background: T.cardElev, border: `1px solid ${T.borderSoft}`, borderRadius: 4, padding: "20px 8px 8px" }}>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={nwHistoryWindow} margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                        tickLine={false}
                        axisLine={{ stroke: T.border }}
                        angle={-45}
                        textAnchor="end"
                        height={50}
                      />
                      <YAxis
                        tickFormatter={valuesHidden ? () => "" : fmtUSDAxis}
                        tick={{ fontFamily: FONT_MONO, fontSize: 10, fill: T.textFaint }}
                        tickLine={false}
                        axisLine={false}
                        width={valuesHidden ? 16 : 64}
                      />
                      <Tooltip
                        cursor={{ fill: T.border + "44" }}
                        content={({ active, payload }) =>
                          active && payload?.length && !valuesHidden ? (
                            <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 4, padding: "8px 12px", fontFamily: FONT_MONO, fontSize: 11, color: T.text }}>
                              <div style={{ color: T.textDim, marginBottom: 4 }}>{payload[0].payload.month}</div>
                              <div>{fmtUSD(payload[0].payload.value)}</div>
                            </div>
                          ) : null
                        }
                      />
                      <Bar dataKey="value" name="Net Worth" fill={T.gold} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <InfoHelp title="Total Net Worth History">
                  One snapshot per month — your total net worth at the last app load of that
                  month. Unlike the performance chart, this includes ALL holdings (Cash,
                  Unallocated, BRA Fixed Income).
                </InfoHelp>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

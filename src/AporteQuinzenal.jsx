import InfoHelp from "./InfoHelp.jsx";
// src/AporteQuinzenal.jsx
// Tab: Contributions
// Item 25: monthly plan → split into two halves
// Item 26: track invested vs planned per half (this month)
// Item 27: full contribution history bar chart (buy transactions, excluding DELL vesting)

import { useEffect, useState, useMemo, useRef } from "react";
import { Plus, Trash2, ChevronDown, ChevronRight, Pencil, Check, X } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { fetchDividendsCached } from "./lib/dividendsCache.js";
import { grossDellSalesUSD, initialDellPlan, previousDellSaleMonth, validDellAmount } from "./lib/contributionDell.js";
import AccumulatedInvestmentCard, { GrowthTooltip } from "./AccumulatedInvestmentCard.jsx";
import { buildContributionHistory } from "./lib/contributionHistory.js";
import {
  computeMonthlyInvested,
  computeHalfInvested,
  contributionRollover,
  localContributionDate,
  reconcileContributionCapacityHistory,
} from "./lib/contributionCapacity.js";

const FONT_DISPLAY = "'Fraunces', Georgia, serif";
const FONT_BODY = "'Manrope', system-ui, sans-serif";
const FONT_MONO = "'JetBrains Mono', 'Geist Mono', monospace";

const T = {
  bg: "#0b0d10",
  card: "#13161b",
  cardElev: "#191d24",
  border: "#222831",
  borderSoft: "#1a1e25",
  text: "#ece8e0",
  textDim: "#8a8f99",
  textFaint: "#5a5f69",
  gold: "#c9a961",
  goldDim: "#7a6840",
  green: "#7dd3a4",
  red: "#e88c8c",
};

const LS_REALIZADO = "aporteRealizado"; // kept only to clean up on mount

const DEFAULT_CONFIG = {
  monthlyFixed: "",
  dividendsLastMonth: "",
  extras: [],
};

const INPUT_STYLE = {
  background: "#191d24",
  border: "1px solid #222831",
  borderRadius: 4,
  color: "#ece8e0",
  fontFamily: FONT_MONO,
  fontSize: 13,
  padding: "5px 8px",
  width: 100,
  textAlign: "right",
  outline: "none",
};

const DATE_INPUT_STYLE = {
  background: "#191d24",
  border: "1px solid #222831",
  borderRadius: 4,
  color: "#ece8e0",
  fontFamily: FONT_MONO,
  fontSize: 12,
  padding: "5px 8px",
  outline: "none",
  colorScheme: "dark",
  flex: 1,
  minWidth: 0,
};

const PERIOD_OPTIONS = ["Month", "Quarter", "Half", "Year"];

// ── Helpers ──────────────────────────────────────────────────────────────────

function authHeaders(auth) {
  const h = {};
  if (auth?.googleToken) h["x-google-token"] = auth.googleToken;
  if (auth?.password) h["x-app-password"] = auth.password;
  return h;
}

// Local (not UTC) "today" as YYYY-MM-DD — UTC rolls over hours before local
// midnight for negative-offset timezones (US Central, Brazil, etc), which was
// causing dividends to show as already-received a day early. Same helper/fix
// already applied in App.jsx (Alerts), Events.jsx, Dividends.jsx, Performance.jsx.
function localTodayISO(d = new Date()) {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

async function fetchTransactions(auth) {
  const res = await fetch("/api/transactions", { headers: authHeaders(auth) });
  if (res.status === 401) {
    const err = new Error("Unauthorized");
    err.code = 401;
    throw err;
  }
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const j = await res.json();
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  return {
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    bondIncome: Array.isArray(data.bondIncome) ? data.bondIncome : [],
  };
}

async function fetchContributionsHistory(auth) {
  const res = await fetch("/api/contributions-history", { headers: authHeaders(auth) });
  if (res.status === 401) {
    const err = new Error("Unauthorized");
    err.code = 401;
    throw err;
  }
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const j = await res.json();
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  return data.history && typeof data.history === "object" ? data.history : {};
}

async function putContributionsSnapshot(auth, month, snapshot, reconcileInvested, expectedPlanRevision) {
  const res = await fetch("/api/contributions-history", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(auth) },
    body: JSON.stringify({ month, snapshot, reconcileInvested, expectedPlanRevision }),
  });
  if (!res.ok) throw Object.assign(new Error(`Error ${res.status}`), { code: res.status });
  return res.json();
}

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

// "2026-06" -> "Jun 2026"
function monthKeyLabel(key) {
  const [y, m] = key.split("-");
  const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}


function fmtUSD(n, hidden) {
  if (hidden) return "$ ••••";
  if (n == null || isNaN(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function fmtAxisUSD(n) {
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}

function currentMonthLabel() {
  return new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function daysInCurrentMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
}

// ── Sub-components (defined outside to prevent React remounting on re-render) ─


function CardToggle({ label, sub, help, open, onToggle }) {
  return (
    <div style={{ position: "relative" }}>
    <button
      onClick={onToggle}
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "none",
        border: "none",
        cursor: "pointer",
        padding: "14px 20px",
        textAlign: "left",
      }}
    >
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, paddingRight: help ? 32 : 0 }}>
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 11,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: T.gold,
            fontWeight: 600,
          }}
        >
          {label}
        </span>
        {sub && (
          <span style={{ fontFamily: FONT_BODY, fontSize: 12, color: T.textDim }}>
            {sub}
          </span>
        )}
      </span>
      <ChevronDown
        size={16}
        color={T.gold}
        style={{
          transform: open ? "rotate(180deg)" : "rotate(0deg)",
          transition: "transform 0.2s",
          flexShrink: 0,
        }}
      />
    </button>
    {help && <span style={{ position: "absolute", right: 42, top: 12 }}><InfoHelp title={label}>{help}</InfoHelp></span>}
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

function PlanRow({ label, value, onChange }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "9px 0",
        borderBottom: `1px solid ${T.borderSoft}`,
      }}
    >
      <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.textDim, flex: 1 }}>
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: T.textFaint }}>$</span>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          style={INPUT_STYLE}
        />
      </div>
    </div>
  );
}

// Monthly fixed amount: presets to the previous month's saved value, but is
// gated behind an Edit → Save flow so a stored value is only changed when the
// user explicitly confirms. Blank (placeholder) when there's no prior month.
function MonthlyFixedRow({ value, prevMonthValue, valuesHidden, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");

  // Keep the draft in sync with the stored value while not actively editing.
  useEffect(() => {
    if (!editing) setDraft(value ?? "");
  }, [value, editing]);

  const hasValue = value !== "" && value != null;
  const iconBtn = {
    background: "transparent",
    border: `1px solid ${T.border}`,
    borderRadius: 4,
    color: T.textDim,
    padding: "4px 6px",
    display: "flex",
    alignItems: "center",
    cursor: "pointer",
  };

  return (
    <div style={{ padding: "9px 0", borderBottom: `1px solid ${T.borderSoft}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.textDim, flex: 1 }}>
          Monthly fixed amount
        </span>
        {!editing ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: hasValue ? T.text : T.textFaint }}>
              {hasValue ? fmtUSD(parseFloat(value) || 0, valuesHidden) : "Not set"}
            </span>
            <button
              type="button"
              onClick={() => { setDraft(value ?? ""); setEditing(true); }}
              title="Edit monthly fixed amount"
              style={iconBtn}
            >
              <Pencil size={12} />
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: T.textFaint }}>$</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="0"
              autoFocus
              style={{ ...INPUT_STYLE, width: 90 }}
            />
            <button
              type="button"
              onClick={() => { onSave(draft); setEditing(false); }}
              title="Save"
              style={{ ...iconBtn, border: `1px solid ${T.gold}`, color: T.gold }}
            >
              <Check size={12} />
            </button>
            <button
              type="button"
              onClick={() => { setDraft(value ?? ""); setEditing(false); }}
              title="Cancel"
              style={iconBtn}
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>
      {editing && prevMonthValue != null && (
        <div style={{ fontFamily: FONT_BODY, fontSize: 10, color: T.textFaint, textAlign: "right", marginTop: 4 }}>
          Last month: {fmtUSD(prevMonthValue, valuesHidden)}
        </div>
      )}
    </div>
  );
}

function DellPlanRow({ value, sourceMonth, valuesHidden, onSave, loadError, saveError, onRetry }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(null);
  const buttonStyle = {
    background: "transparent", border: `1px solid ${T.border}`, borderRadius: 4,
    color: T.textDim, padding: "5px 6px", display: "inline-flex", alignItems: "center", cursor: "pointer",
  };
  function save() {
    if (!validDellAmount(draft)) {
      setError("Enter a non-negative amount.");
      return;
    }
    onSave(Number(draft));
    setEditing(false);
    setError(null);
  }
  return <div style={{ padding: "9px 0", borderBottom: `1px solid ${T.borderSoft}` }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", flex: 1 }}>
        <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.textDim }}>
          {sourceMonth ? "DELL sale (last month)" : "DELL sale"}
        </span>
        <InfoHelp title="DELL sale plan">
          {sourceMonth
            ? `Gross proceeds (shares × sale price, before fees) from DELL sales recorded in Transactions for ${monthKeyLabel(sourceMonth)}.`
            : "November 2026 starts with $7,920 (24 shares × $330) for contributions funded from existing cash. You can edit the amount for this month."}
        </InfoHelp>
      </div>
      {value === null ? <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>{loadError ? "Unavailable" : "Loading…"}</span> :
        editing ? <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: T.textFaint }}>$</span>
          <input aria-label="DELL sale amount" type="number" inputMode="decimal" min="0" step="0.01" value={draft}
            onChange={e => { setDraft(e.target.value); setError(null); }} autoFocus
            onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") { setEditing(false); setError(null); } }}
            style={{ ...INPUT_STYLE, width: 90 }} />
          <button type="button" aria-label="Save DELL sale" onClick={save} style={{ ...buttonStyle, color: T.gold }}><Check size={12} /></button>
          <button type="button" aria-label="Cancel DELL edit" onClick={() => { setEditing(false); setError(null); }} style={buttonStyle}><X size={12} /></button>
        </div> : <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: value > 0 ? T.text : T.textFaint }}>{fmtUSD(value, valuesHidden)}</span>
          {!sourceMonth && <button type="button" aria-label="Edit DELL sale" onClick={() => { setDraft(String(value)); setEditing(true); }} style={buttonStyle}><Pencil size={12} /></button>}
          {!sourceMonth && <button type="button" aria-label="Zero DELL sale" disabled={value === 0} onClick={() => onSave(0)} style={{ ...buttonStyle, opacity: value === 0 ? 0.4 : 1 }}><Trash2 size={12} /></button>}
        </div>}
    </div>
    {(error || loadError || saveError) && <div role="alert" style={{ fontFamily: FONT_BODY, fontSize: 12, color: T.red, marginTop: 6 }}>
      {error || (loadError ? "Could not load the saved plan." : "Plan not saved. Retry before leaving this tab.")}
      {!error && <button type="button" onClick={onRetry} style={{ ...buttonStyle, marginLeft: 8 }}>Retry</button>}
    </div>}
  </div>;
}

// Remount at a local calendar boundary, so an open tab cannot carry November's
// manual amount (or an unsaved editor draft) into December.
export default function Contributions(props) {
  const [month, setMonth] = useState(currentMonthKey);
  useEffect(() => {
    const checkMonth = () => setMonth(currentMonthKey());
    const timer = setInterval(checkMonth, 30000);
    window.addEventListener("focus", checkMonth);
    return () => { clearInterval(timer); window.removeEventListener("focus", checkMonth); };
  }, []);
  return <AporteQuinzenal key={month} {...props} month={month} />;
}

// ── Main component ────────────────────────────────────────────────────────────

function AporteQuinzenal({ auth, onAuthFail, valuesHidden, month, liveUsdBrlRate }) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [day, setDay] = useState(() => Number(localContributionDate().slice(-2)));

  const [windowWidth, setWindowWidth] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 375));
  useEffect(() => {
    function handleResize() { setWindowWidth(window.innerWidth); }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const [transactions, setTransactions] = useState([]);
  const [bondIncome, setBondIncome] = useState([]);
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState(null);
  const [divLastMonth, setDivLastMonth] = useState(null);
  const [pendingDividends, setPendingDividends] = useState([]);
  const [divPlanComplete, setDivPlanComplete] = useState(null);

  const [groupBy, setGroupBy] = useState("Month");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [planOpen, setPlanOpen] = useState(true);
  const [realizadoOpen, setRealizadoOpen] = useState(true);
  const [histOpen, setHistOpen] = useState(true);
  const [capacityOpen, setCapacityOpen] = useState(true);

  const [capacityHistory, setCapacityHistory] = useState({}); // { "YYYY-MM": snapshot }
  const [capacityLoaded, setCapacityLoaded] = useState(false);
  const capacitySaveQueue = useRef(Promise.resolve());
  const [manualDellSale, setManualDellSale] = useState(null);
  const dellSaleMonth = previousDellSaleMonth(month);
  const [capacityLoadError, setCapacityLoadError] = useState(false);
  const [capacitySaveError, setCapacitySaveError] = useState(false);
  const [saveRetry, setSaveRetry] = useState(0);
  const saveRevision = useRef(0);
  const planRevision = useRef(null);
  const planConflict = useRef(false);
  const [capacityConflict, setCapacityConflict] = useState(false);

  function loadCapacity() {
    setCapacityLoaded(false);
    setCapacityLoadError(false);
    fetchContributionsHistory(auth)
      .then(hist => {
        setCapacityHistory(hist);
        planRevision.current = hist[month]?.planRevision || hist[month]?.savedAt || null;
        planConflict.current = false;
        setCapacityConflict(false);
        setCapacitySaveError(false);
        const lastPriorMonth = Object.keys(hist).filter(k => /^\d{4}-\d{2}$/.test(k) && k < month).sort().at(-1);
        const savedPlan = hist[month] || hist[lastPriorMonth];
        setConfig({
          ...DEFAULT_CONFIG,
          monthlyFixed: Number.isFinite(savedPlan?.monthlyFixed) ? String(savedPlan.monthlyFixed) : "",
          extras: (Array.isArray(savedPlan?.extras) ? savedPlan.extras : []).map(e => ({
            label: e.name, value: String(e.amount ?? ""),
          })),
        });
        if (!dellSaleMonth) setManualDellSale(initialDellPlan(month, hist[month]));
        setCapacityLoaded(true);
      })
      .catch(e => {
        if (e.code === 401) { onAuthFail(); return; }
        setCapacityLoadError(true);
      });
  }

  const [newExtraLabel, setNewExtraLabel] = useState("");
  const [newExtraValue, setNewExtraValue] = useState("");

  const usdBrlRate = useMemo(() => {
    if (liveUsdBrlRate > 0) return liveUsdBrlRate;
    const v = parseFloat(localStorage.getItem("usdBrlRate"));
    return isFinite(v) && v > 0 ? v : 5.7;
  }, [liveUsdBrlRate]);

  useEffect(() => {
    localStorage.removeItem(LS_REALIZADO);
    loadCapacity();
    fetchTransactions(auth)
      .then(({ transactions: txs, bondIncome: bi }) => {
        setTransactions(txs);
        setBondIncome(bi);
        setTxLoading(false);
        // Dividends last month - shared cache (memory + localStorage) across the
        // Dividends/Performance/Contributions tabs, see src/lib/dividendsCache.js.
        // A cached hit (from this session or a previous page load) renders
        // instantly instead of "Loading…"; the fresh fetch always runs in the
        // background and silently overwrites the KPI if the value differs.
        const applyDivData = (data, authoritative) => {
          if (!Array.isArray(data?.events)) {
            if (authoritative) {
              setPendingDividends([]);
              setDivPlanComplete(false);
            }
            return;
          }
          const now = new Date();
          const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const prefix = `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, "0")}-`;
          // Bucket by e.date (= payDate when known, else ex-date) — the same basis
          // the Dividends tab uses, so the two screens stay in lockstep. Foreign tax
          // withheld (data.foreignTax, negative totalReceived) is netted in too —
          // dividend events carry the GROSS amount Fidelity reported.
          const apiTotal = [...(data.events || []), ...(data.foreignTax || [])]
            .filter((e) => e.date && e.date.startsWith(prefix))
            .reduce((sum, e) => sum + (parseFloat(e.totalReceived) || 0), 0);
          // Add real bond interest payments not returned by /api/dividends.
          // This MUST mirror buildBondEvents() in Dividends.jsx (which treats
          // entries with kind="interest" OR no kind at all as real bond interest)
          // so this KPI stays in lockstep with the Dividends tab's "previous
          // month" total. Stock dividends (kind="dividend") are excluded here —
          // they already arrive via apiTotal from /api/dividends, so counting
          // them again would double-count.
          const bondTotal = (bi || [])
            .filter((e) => e && (e.kind === "interest" || !e.kind) && e.date && e.date.startsWith(prefix) && Number(e.amount) > 0)
            .reduce((sum, e) => sum + Number(e.amount), 0);
          setDivLastMonth(apiTotal + bondTotal);
          if (authoritative) {
            const coverage = data.meta?.previousMonthCoverage;
            const matchesMonth = coverage?.month === prefix.slice(0, 7);
            setPendingDividends(matchesMonth && Array.isArray(coverage.pending) ? coverage.pending : []);
            setDivPlanComplete(matchesMonth && coverage.complete === true);
          }
        };
        const { cached, fresh } = fetchDividendsCached({
          auth,
          transactions: txs,
          bondIncome: bi,
          todayISO: localTodayISO(),
        });
        if (cached) applyDivData(cached, false);
        fresh
          .then(data => applyDivData(data, true))
          .catch(() => {
            setPendingDividends([]);
            setDivPlanComplete(false);
          });
      })
      .catch((e) => {
        if (e.code === 401) {
          onAuthFail();
          return;
        }
        setTxError(e.message || "Failed to load transactions");
        setTxLoading(false);
      });
  }, []);

  useEffect(() => {
    const update = () => setDay(Number(localContributionDate().slice(-2)));
    const timer = setInterval(update, 10000);
    window.addEventListener("focus", update);
    return () => { clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);

  function updateConfig(patch) {
    if (capacityLoaded && !planConflict.current) setConfig(current => ({ ...current, ...patch }));
  }

  // Previous month's saved "monthly fixed amount" (from the capacity snapshots).
  // Used to preset the current month's value. null when there's no prior value.
  const prevMonthFixed = useMemo(() => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const v = Number(capacityHistory[key]?.monthlyFixed);
    return isFinite(v) && v > 0 ? v : null;
  }, [capacityHistory]);

  function addExtra() {
    const label = newExtraLabel.trim();
    if (!label) return;
    updateConfig({ extras: [...(config.extras || []), { label, value: newExtraValue }] });
    setNewExtraLabel("");
    setNewExtraValue("");
  }

  function removeExtra(i) {
    updateConfig({ extras: (config.extras || []).filter((_, idx) => idx !== i) });
  }

  const dellSale = useMemo(() => {
    if (!dellSaleMonth) return manualDellSale;
    if (txLoading || txError) return null;
    return grossDellSalesUSD(transactions, dellSaleMonth, usdBrlRate);
  }, [dellSaleMonth, manualDellSale, txLoading, txError, transactions, usdBrlRate]);

  const planTotal = useMemo(() => {
    const fixed = parseFloat(config.monthlyFixed) || 0;
    const extrasSum = (config.extras || []).reduce(
      (s, e) => s + (parseFloat(e.value) || 0),
      0
    );
    return fixed + (divLastMonth ?? 0) + (dellSale ?? 0) + extrasSum;
  }, [config, divLastMonth, dellSale]);

  const halfPlanned = planTotal / 2;
  const days = daysInCurrentMonth();

  const { half1Auto, half2Auto } = useMemo(() => {
    if (!transactions || transactions.length === 0)
      return { half1Auto: 0, half2Auto: 0 };
    const now = new Date();
    const { half1, half2 } = computeHalfInvested(transactions, usdBrlRate, now.getFullYear(), now.getMonth() + 1);
    return { half1Auto: half1, half2Auto: half2 };
  }, [transactions, usdBrlRate]);

  // ── Chunk A: rollover ──
  // Semantics: "deficit rolls into the 2nd half, monthly total stays fixed".
  // The month goal is planTotal and never changes. The 1st-half goal is
  // halfPlanned (= planTotal/2). Whatever was NOT invested in the 1st half
  // (deficit) is added to the 2nd-half goal. A 1st-half surplus makes the 2nd
  // cheaper. All derived from half1Auto / half2Auto / halfPlanned — no fetch.
  const rollover = useMemo(() => contributionRollover(planTotal, half1Auto, half2Auto, day),
    [planTotal, half1Auto, half2Auto, day]);

  // ── Chunk B: auto-snapshot the CURRENT month (idempotent overwrite) ──
  // Runs once history + dividends + transactions are loaded. Always overwrites
  // the current month with the freshest plan values and reconciles `invested`
  // for existing past snapshots from the latest transactions. Historical plan
  // fields stay untouched and no missing month is invented. The same single
  // read-modify-write also keeps capacityHistory in sync for immediate display.
  useEffect(() => {
    if (!capacityLoaded || txLoading || txError || divPlanComplete === null || dellSale === null || month !== currentMonthKey()) return;
    const snapshot = {
      monthlyFixed: parseFloat(config.monthlyFixed) || 0,
      dividends: divLastMonth ?? 0,
      dellSale,
      dellSaleMode: dellSaleMonth ? "previous-month" : "manual",
      extras: (config.extras || []).map((e) => ({
        name: e.label,
        amount: parseFloat(e.value) || 0,
      })),
      planTotal,
      planComplete: divPlanComplete,
      dividendAmountAvailable: Number.isFinite(divLastMonth),
      invested: computeMonthlyInvested(transactions, usdBrlRate, month),
    };
    const reconciled = reconcileContributionCapacityHistory(
      capacityHistory,
      transactions,
      usdBrlRate
    );
    const reconcileInvested = Object.fromEntries(
      Object.entries(reconciled)
        .filter(([key]) => /^\d{4}-\d{2}$/.test(key))
        .map(([key, value]) => [key, value.invested])
    );
    setCapacityHistory({
      ...reconciled,
      [month]: { ...snapshot, savedAt: new Date().toISOString() },
    });
    // Config edits can retrigger this effect quickly. Serialize the complete
    // reconciliation + current snapshot write so an older response can never
    // overwrite a newer one in Redis.
    const revision = ++saveRevision.current;
    capacitySaveQueue.current = capacitySaveQueue.current
      .then(() => {
        if (planConflict.current) throw Object.assign(new Error("Plan needs reloading"), { code: 409 });
        return putContributionsSnapshot(auth, month, snapshot, reconcileInvested, planRevision.current);
      })
      .then(data => {
        planRevision.current = data.planRevision || data.savedAt;
        window.dispatchEvent(new Event("contributions-saved"));
        if (revision === saveRevision.current) setCapacitySaveError(false);
      })
      .catch(err => {
        if (err.code === 409) {
          planConflict.current = true;
          setCapacityConflict(true);
        } else if (revision === saveRevision.current) setCapacitySaveError(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    capacityLoaded,
    txLoading,
    divLastMonth,
    divPlanComplete,
    config.monthlyFixed,
    config.extras,
    dellSale,
    dellSaleMonth,
    planTotal,
    half1Auto,
    half2Auto,
    saveRetry,
  ]);

  // Months sorted most-recent first for the capacity table.
  const capacityRows = useMemo(() => {
    return Object.keys(capacityHistory)
      .filter((k) => /^\d{4}-\d{2}$/.test(k))
      .sort()
      .reverse()
      .map((k) => ({ month: k, ...capacityHistory[k] }));
  }, [capacityHistory]);

  const chartData = useMemo(
    () => buildContributionHistory(transactions, usdBrlRate, groupBy, fromDate, toDate, localTodayISO()),
    [transactions, usdBrlRate, groupBy, fromDate, toDate]
  );
  const hasChartData = chartData.some((d) => d.value > 0);

  // Limit x-axis ticks to avoid overlap on small screens
  const xInterval = chartData.length > 12 ? Math.ceil(chartData.length / 10) - 1 : 0;

  const cardStyle = {
    background: T.card,
    border: `1px solid ${T.borderSoft}`,
    borderRadius: 4,
    marginBottom: 16,
    position: "relative",
    overflow: "hidden",
  };

  const goldAccent = {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    background: `linear-gradient(to right, ${T.gold}, transparent)`,
  };

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ display: windowWidth >= 768 ? "flex" : "block", gap: 16, alignItems: "flex-start" }}>
      {/* ── Monthly Plan ── */}
      <section style={{ ...cardStyle, flex: windowWidth >= 768 ? "3 1 0" : undefined }}>
        <div style={goldAccent} />
        <CardToggle
          label="Monthly Plan"
          sub={currentMonthLabel()}
          open={planOpen}
          onToggle={() => setPlanOpen((v) => !v)}
        />
        {planOpen && (
          <div style={{ padding: "0 20px 20px" }}>
            {capacityConflict && <div role="status" style={{ color: T.red, fontSize: 12 }}>
              This plan changed on another device. Reload before editing.
              <button type="button" onClick={loadCapacity} style={{ marginLeft: 6 }}>Reload plan</button>
            </div>}
            <MonthlyFixedRow
              value={config.monthlyFixed}
              prevMonthValue={prevMonthFixed}
              valuesHidden={valuesHidden}
              onSave={(v) => updateConfig({ monthlyFixed: v })}
            />
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"9px 0", borderBottom:`1px solid ${T.borderSoft}` }}>
              <span style={{ fontFamily:FONT_BODY, fontSize:13, color:T.textDim, flex:1 }}>Dividends (last month)</span>
              {divLastMonth === null ? (
                <span role="status" style={{ fontSize: 12, color: divPlanComplete === false ? T.red : T.textDim }}>
                  {divPlanComplete === false ? "Unavailable" : "Loading…"}
                </span>
              ) : (
                <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                  <span style={{ fontFamily:FONT_MONO, fontSize:13, color: divLastMonth > 0 ? T.text : T.textFaint }}>
                    {fmtUSD(divLastMonth, valuesHidden)}
                  </span>
                  {divPlanComplete === false && <span role="status" style={{ fontSize: 11, color: T.gold }}>Provisional</span>}
                  <InfoHelp title="Dividends source">
                    Received dividends from the previous month, from the Dividends tab.
                    {divPlanComplete === false && " The contribution plan and Dynamic rebalance use the amount shown. It may change as payment data is updated."}
                    {divPlanComplete === false && pendingDividends.length > 0 && (
                      <ul aria-label="Dividend data coverage" style={{ paddingLeft: 18, marginBottom: 0 }}>
                        {pendingDividends.map(({ ticker, exDates, historyUnavailable }) => (
                          <li key={ticker}>
                            <strong>{ticker}</strong>
                            {historyUnavailable ? " · Dividend history unavailable." : ` · Payment date unconfirmed for ex-dividend dates: ${exDates.join(", ")}.`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </InfoHelp>
                </div>
              )}
            </div>
            <DellPlanRow
              value={!dellSaleMonth && (txLoading || divPlanComplete === null || txError) ? null : dellSale}
              sourceMonth={dellSaleMonth}
              valuesHidden={valuesHidden}
              onSave={value => { if (!planConflict.current) setManualDellSale(value); }}
              loadError={capacityLoadError || Boolean(txError)}
              saveError={capacitySaveError}
              onRetry={() => txError ? window.location.reload() : capacityLoadError ? loadCapacity() : setSaveRetry(v => v + 1)}
            />

            {/* Dynamic extras */}
            {(config.extras || []).map((extra, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "9px 0",
                  borderBottom: `1px solid ${T.borderSoft}`,
                }}
              >
                <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.textDim, flex: 1 }}>
                  {extra.label}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.text }}>
                    {fmtUSD(Number(extra.value) || 0, valuesHidden)}
                  </span>
                  <button
                    onClick={() => removeExtra(i)}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: T.textFaint,
                      padding: 2,
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}

            {/* Add extra row */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
              <input
                type="text"
                value={newExtraLabel}
                onChange={(e) => setNewExtraLabel(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addExtra(); }}
                placeholder="Extra label…"
                style={{
                  flex: 1,
                  background: T.cardElev,
                  border: `1px solid ${T.border}`,
                  borderRadius: 4,
                  color: T.text,
                  fontFamily: FONT_BODY,
                  fontSize: 12,
                  padding: "5px 8px",
                  outline: "none",
                }}
              />
              <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: T.textFaint }}>$</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={newExtraValue}
                onChange={(e) => setNewExtraValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addExtra(); }}
                placeholder="0"
                style={{ ...INPUT_STYLE, width: 90 }}
              />
              <button
                onClick={addExtra}
                style={{
                  background: T.goldDim,
                  border: "none",
                  borderRadius: 4,
                  cursor: "pointer",
                  color: T.text,
                  padding: "6px 10px",
                  fontFamily: FONT_MONO,
                  fontSize: 11,
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  flexShrink: 0,
                }}
              >
                <Plus size={12} />
                Add
              </button>
            </div>

            {/* Total breakdown */}
            <div style={{ marginTop: 20, borderTop: `1px solid ${T.border}`, paddingTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.textDim }}>
                  Monthly total
                </span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 16, color: T.text, fontWeight: 600 }}>
                  {fmtUSD(planTotal, valuesHidden)}
                </span>
              </div>

              <div style={{ display: "flex", gap: 12 }}>
                {[1, 2].map((half) => (
                  <div
                    key={half}
                    style={{
                      flex: 1,
                      background: T.cardElev,
                      borderRadius: 4,
                      padding: "12px 14px",
                      border: `1px solid ${T.border}`,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 10,
                        color: T.gold,
                        letterSpacing: "0.12em",
                        textTransform: "uppercase",
                        marginBottom: 4,
                      }}
                    >
                      {half === 1 ? "1st" : "2nd"} Half
                    </div>
                    <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.textFaint, marginBottom: 6 }}>
                      {half === 1 ? "1–15" : `16–${days}`}
                    </div>
                    <div style={{ fontFamily: FONT_MONO, fontSize: 15, color: T.text, fontWeight: 600 }}>
                      {fmtUSD(halfPlanned, valuesHidden)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ── This Month (Track) ── */}
      <section style={{ ...cardStyle, flex: windowWidth >= 768 ? "2 1 0" : undefined, marginTop: windowWidth >= 768 ? 0 : 16 }}>
        <div style={goldAccent} />
        <CardToggle
          label="This Month"
          sub={currentMonthLabel()}
          open={realizadoOpen}
          onToggle={() => setRealizadoOpen((v) => !v)}
        />
        {realizadoOpen && (
          <div style={{ padding: "0 20px 20px" }}>
            {[1, 2].map((half) => {
              const invested = half === 1 ? half1Auto : half2Auto;
              const planned = half === 1 ? rollover.half1Target : rollover.half2Target;
              const remaining = half === 1 ? rollover.half1Remaining : rollover.half2Remaining;
              const done = invested >= planned && planned > 0;
              const dateRange = half === 1 ? "1-15" : `16-${days}`;
              const rolledUp = half === 2 && rollover.half1Deficit > 0;

              return (
                <div
                  key={half}
                  style={{
                    padding: "16px 0",
                    borderBottom: half === 1 ? `1px solid ${T.borderSoft}` : "none",
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: 11,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      color: T.gold,
                      marginBottom: 12,
                    }}
                  >
                    {half === 1 ? "1st" : "2nd"} Half - {dateRange}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 11, color: T.textFaint, marginBottom: 5 }}>
                        Planned
                      </div>
                      <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: rolledUp ? T.gold : T.textDim }}>
                        {fmtUSD(planned, valuesHidden)}
                      </div>
                      {rolledUp && (
                        <div
                          style={{ fontFamily: FONT_BODY, fontSize: 10, color: T.gold, marginTop: 3 }}
                        >
                          +{fmtUSD(rollover.half1Deficit, valuesHidden)} rollover<InfoHelp title="Contribution rollover">Rolled over from the first-half deficit.</InfoHelp>
                        </div>
                      )}
                    </div>

                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 11, color: T.textFaint, marginBottom: 5 }}>
                        Invested
                      </div>
                      {txLoading ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                          Loading...
                        </div>
                      ) : txError ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textFaint }}>
                          --
                        </div>
                      ) : (
                        <div>
                          <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.text }}>
                            {fmtUSD(invested, valuesHidden)}
                          </div>
                          <div style={{ fontFamily: FONT_BODY, fontSize: 10, color: T.textFaint, marginTop: 3 }}>
                            from Transactions
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 11, color: T.textFaint, marginBottom: 5 }}>
                        Remaining
                      </div>
                      {txLoading ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                          Loading...
                        </div>
                      ) : txError ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textFaint }}>
                          --
                        </div>
                      ) : done ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.green }}>
                          Done
                        </div>
                      ) : (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: planned > 0 ? T.text : T.textFaint }}>
                          {fmtUSD(remaining, valuesHidden)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Month totalizer */}
            <div style={{ marginTop: 4, borderTop: `1px solid ${T.border}`, paddingTop: 16 }}>
              {(() => {
                const monthDone = rollover.totalInvested >= planTotal && planTotal > 0;
                return (
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 11, color: T.textFaint, marginBottom: 5 }}>
                        Month total
                      </div>
                      <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                        {fmtUSD(planTotal, valuesHidden)}
                      </div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 11, color: T.textFaint, marginBottom: 5 }}>
                        Invested
                      </div>
                      {txLoading ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>Loading...</div>
                      ) : txError ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textFaint }}>--</div>
                      ) : (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.text, fontWeight: 600 }}>
                          {fmtUSD(rollover.totalInvested, valuesHidden)}
                        </div>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 11, color: T.textFaint, marginBottom: 5 }}>
                        Remaining for month
                      </div>
                      {txLoading ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>Loading...</div>
                      ) : txError ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.textFaint }}>--</div>
                      ) : monthDone ? (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.green, fontWeight: 600 }}>
                          Month Done
                        </div>
                      ) : (
                        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: planTotal > 0 ? T.text : T.textFaint, fontWeight: 600 }}>
                          {fmtUSD(rollover.monthRemaining, valuesHidden)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </section>
      </div>

      {/* ── Contribution History ── */}
      <section style={{ ...cardStyle, marginBottom: 0 }}>
        <div style={goldAccent} />
        <CardToggle
          label="Contribution History"
          help="DELL is excluded from contribution history because stock vesting is not a cash contribution."
          open={histOpen}
          onToggle={() => setHistOpen((v) => !v)}
        />
        {histOpen && (
          <div style={{ padding: "0 20px 24px" }}>
            {/* Group-by selector */}
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              {PERIOD_OPTIONS.map((p) => {
                const active = groupBy === p;
                return (
                  <button
                    key={p}
                    title={p}
                    aria-label={p}
                    aria-pressed={groupBy === p}
                    onClick={() => setGroupBy(p)}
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
                    {p[0]}
                  </button>
                );
              })}
            </div>

            {/* Date range filter */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 20 }}>
              <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.textFaint, flexShrink: 0 }}>
                From
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                style={DATE_INPUT_STYLE}
              />
              <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.textFaint, flexShrink: 0 }}>
                to
              </span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                style={DATE_INPUT_STYLE}
              />
              {(fromDate || toDate) && (
                <button
                  onClick={() => { setFromDate(""); setToDate(""); }}
                  style={{
                    background: "none",
                    border: `1px solid ${T.border}`,
                    borderRadius: 4,
                    color: T.textDim,
                    fontFamily: FONT_MONO,
                    fontSize: 11,
                    padding: "5px 8px",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  Clear
                </button>
              )}
            </div>

            {txLoading && (
              <div style={{ textAlign: "center", padding: "40px 0", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                Loading…
              </div>
            )}

            {txError && (
              <div style={{ textAlign: "center", padding: "40px 0", fontFamily: FONT_MONO, fontSize: 13, color: T.red }}>
                {txError}
              </div>
            )}

            {!txLoading && !txError && !hasChartData && (
              <div style={{ textAlign: "center", padding: "40px 0", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                No buy transactions recorded yet
              </div>
            )}

            {!txLoading && !txError && hasChartData && (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 4, left: 0, bottom: 50 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontFamily: FONT_MONO, fontSize: 11, fill: T.textDim }}
                    axisLine={{ stroke: T.border }}
                    tickLine={false}
                    angle={-45}
                    textAnchor="end"
                    interval={xInterval}
                    height={55}
                  />
                  <YAxis
                    tickFormatter={valuesHidden ? () => "•••" : fmtAxisUSD}
                    tick={{ fontFamily: FONT_MONO, fontSize: 11, fill: T.textDim }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    trigger="click"
                    content={(props) => (
                      <GrowthTooltip {...props} valuesHidden={valuesHidden} groupBy={groupBy} theme={T} font={FONT_MONO} />
                    )}
                  />
                  <Bar dataKey="value" fill={T.gold} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        )}
      </section>

      <AccumulatedInvestmentCard transactions={transactions} usdBrlRate={usdBrlRate}
        valuesHidden={valuesHidden} loading={txLoading} error={txError} today={localTodayISO()}
        theme={T} fontMono={FONT_MONO} cardStyle={cardStyle}
        goldAccent={goldAccent} CardToggle={CardToggle}
        dateInputStyle={DATE_INPUT_STYLE} />

      {/* ── Contribution Capacity History (Chunk B) ── */}
      {/* Monthly snapshots of planned capacity vs realized, persisted in Redis.
          Limitation: months PRIOR to the first use of this feature have no
          monthlyFixed/extras stored — those cells render as "—" (no invented
          data). The current month is re-snapshotted (idempotent) on every load. */}
      <section style={{ ...cardStyle, marginTop: 16, marginBottom: 0 }}>
        <div style={goldAccent} />
        <CardToggle
          label="Contribution Capacity History"
          open={capacityOpen}
          onToggle={() => setCapacityOpen((v) => !v)}
        />
        {capacityOpen && (
          <div style={{ padding: "0 20px 24px" }}>
            {!capacityLoaded ? (
              <div style={{ textAlign: "center", padding: "40px 0", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                Loading…
              </div>
            ) : capacityRows.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0", fontFamily: FONT_MONO, fontSize: 13, color: T.textDim }}>
                No capacity history yet
              </div>
            ) : (
              <ScrollHintTable>
                <table style={{ width: "100%", minWidth: 620, borderCollapse: "collapse" }}>
                  <colgroup>
                    <col style={{ width: 84 }} />
                    <col /><col /><col /><col /><col /><col /><col />
                  </colgroup>
                  <thead>
                    <tr>
                      {[
                        { label: "Month", align: "left" },
                        { label: "Fixed", align: "right" },
                        { label: "Dividends", align: "right" },
                        { label: "DELL", align: "right" },
                        { label: "Extras", align: "right" },
                        { label: "Planned", align: "right" },
                        { label: "Invested", align: "right" },
                        { label: "Balance", align: "right" },
                      ].map((c) => (
                        <th
                          key={c.label}
                          style={{
                            textAlign: c.align,
                            fontFamily: FONT_MONO,
                            fontSize: 10,
                            letterSpacing: "0.1em",
                            textTransform: "uppercase",
                            color: T.textFaint,
                            fontWeight: 600,
                            padding: "8px 10px",
                            borderBottom: `1px solid ${T.border}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {capacityRows.map((row) => {
                      const extrasSum = (row.extras || []).reduce(
                        (s, e) => s + (parseFloat(e.amount) || 0),
                        0
                      );
                      const planned = row.planTotal != null ? row.planTotal : null;
                      const invested = row.invested != null ? row.invested : null;
                      const balance =
                        planned != null && invested != null ? planned - invested : null;
                      const tdBase = {
                        fontFamily: FONT_MONO,
                        fontSize: 12,
                        textAlign: "right",
                        padding: "9px 10px",
                        borderBottom: `1px solid ${T.borderSoft}`,
                        whiteSpace: "nowrap",
                        color: T.text,
                      };
                      const dash = (v) => (v == null ? "—" : fmtUSD(v, valuesHidden));
                      return (
                        <tr key={row.month}>
                          <td
                            style={{
                              ...tdBase,
                              textAlign: "left",
                              color: T.gold,
                              fontWeight: 600,
                              letterSpacing: "0.04em",
                            }}
                          >
                            {monthKeyLabel(row.month)}
                          </td>
                          <td style={{ ...tdBase, color: T.textDim }}>
                            {dash(row.monthlyFixed)}
                          </td>
                          <td style={{ ...tdBase, color: T.textDim }}>
                            {dash(row.dividends)}
                          </td>
                          <td style={{ ...tdBase, color: T.textDim }}>
                            {dash(row.dellSale)}
                          </td>
                          <td style={{ ...tdBase, color: T.textDim }}>
                            {row.extras == null ? "—" : fmtUSD(extrasSum, valuesHidden)}
                          </td>
                          <td style={{ ...tdBase, fontWeight: 600 }}>
                            {dash(planned)}
                          </td>
                          <td style={{ ...tdBase, color: T.text, fontWeight: 600 }}>
                            {dash(invested)}
                          </td>
                          <td
                            style={{
                              ...tdBase,
                              fontWeight: 600,
                              color:
                                balance == null
                                  ? T.textFaint
                                  : balance > 0.005
                                  ? T.red
                                  : T.green,
                            }}
                          >
                            {dash(balance)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollHintTable>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

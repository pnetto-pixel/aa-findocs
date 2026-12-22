export const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
export const label = (s,max=256) => typeof s === "string" && !!s.trim() && s.length <= max && !/[\x00-\x1F]/.test(s);
export const date = s => typeof s === "string" && /^(19|20)\d\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
export const month = s => typeof s === "string" && /^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(s);
export const money = v => Number.isFinite(v) && Math.abs(v) < 1e15;
const positive = n => money(n) && n > 0;
const optional = (v,check) => v == null || check(v);
const currency = c => ["USD","BRL"].includes(c);
const symbol = s => typeof s === "string" && /^[\w.^=:*-]{1,32}$/.test(s);
const id = s => label(s,300) || Number.isSafeInteger(s);
const list = (v,max,test) => Array.isArray(v) && v.length <= max && v.every(x=>object(x) && test(x));
const unique = rows => new Set(rows.map(x=>String(x.id))).size===rows.length;
export const validHoldings = rows => list(rows,1500,h => id(h.id) &&
  (h.type==="manual" ? label(h.ticker,64) : symbol(h.ticker)) &&
  optional(h.currency,currency) && optional(h.manualCurrency,currency) &&
  ["qty","price","manualValue","manualPrice","target","previousClose"].every(k => optional(h[k],money)) &&
  (h.type!=="manual" ? money(h.qty) : h.manualMode==="value" ? money(h.manualValue) : money(h.qty) && money(h.manualPrice))
) && unique(rows);
export const validTransactions = rows => list(rows,25000,t=>id(t.id) && date(t.date) &&
  (symbol(t.ticker) || (t.assetClass==="Bank Bonds" && label(t.ticker,500))) && ["buy","sell"].includes(t.side) && positive(t.qty) && money(t.price) && t.price>=0 &&
  optional(t.fxRate,positive) && optional(t.effectiveFxRate,positive) && optional(t.currency,currency) && optional(t.fee,money) && optional(t.fees,money) &&
  optional(t.simplefinId,id) && optional(t.accountId,id) && optional(t.notes,s=>typeof s==="string" && s.length<=8192) &&
  optional(t.assetClass,s=>label(s,96)) && (t.maturityDate==="" || optional(t.maturityDate,date)) &&
  // The multi-sale editor cleared the old scalar with "" when linking or
  // unlinking repurchases. Only that optional legacy field has this sentinel.
  (t.harvestRebuySaleId==="" || optional(t.harvestRebuySaleId,id)) &&
  optional(t.harvestRebuySaleIds,ids=>Array.isArray(ids)&&ids.length<=5000&&ids.every(id)) &&
  optional(t.harvestLots,lots=>list(lots,5000,l=>id(l.buyId)&&positive(l.qty)))
) && unique(rows);
export const validIncome = rows => list(rows,25000,v => optional(v.id,id) && date(v.date) && money(v.amount) &&
  optional(v.kind,k=>["interest","dividend","tax"].includes(k)) && optional(v.accountId,id) && optional(v.simplefinId,id) &&
  optional(v.currency,currency) && optional(v.ticker,s=>label(s,500)));
export const validSplits = rows => list(rows,5000,s=>symbol(s.ticker)&&date(s.date)&&positive(s.numerator)&&positive(s.denominator));
// A fixed code identifies the failing section without logging or returning
// user content, row identifiers or JSON parser messages.
export class BookFormatError extends Error {
  constructor(code) {
    super("Invalid stored records");
    this.code = code;
  }
}
export function parseBook(raw,field) {
  let parsed;
  try { parsed = raw===null ? [] : JSON.parse(raw); }
  catch { throw new BookFormatError("FORMAT"); }
  const book = Array.isArray(parsed) ? {[field]:parsed} : parsed;
  if (!object(book) || !optional(book.savedAt, s=>label(s,64) && Number.isFinite(Date.parse(s)))) throw new BookFormatError("FORMAT");
  if (!(field==="holdings" ? validHoldings(book.holdings) : validTransactions(book.transactions))) throw new BookFormatError("RECORDS");
  if (field==="transactions") {
    if (book.bondIncome===undefined) book.bondIncome=[];
    if (book.splitEvents===undefined) book.splitEvents=[];
    if (!validIncome(book.bondIncome)) throw new BookFormatError("INCOME");
    if (!validSplits(book.splitEvents)) throw new BookFormatError("SPLITS");
  }
  return {...book,savedAt:book.savedAt ?? null};
}
export function nextTimestamp(previous) {
  return new Date(Math.max(Date.now(), (Date.parse(previous)||0)+1)).toISOString();
}

export function validRequestBody(req) {
  const body=req.body;
  if (body==null || body==="") return true;
  if (!object(body) || Buffer.byteLength(JSON.stringify(body))>4000000) return false;
  if ("tickers" in body && (!Array.isArray(body.tickers) || body.tickers.length>250 || !body.tickers.every(symbol))) return false;
  if ("todayISO" in body && !date(body.todayISO)) return false;
  if (req.url?.split("?")[0]==="/api/fidelity-pending") return true;
  if ("bondIncome" in body && !validIncome(body.bondIncome)) return false;
  if ("splitEvents" in body && !validSplits(body.splitEvents)) return false;
  if ("holdings" in body && !validHoldings(body.holdings)) return false;
  for (const name of ["transactions","allTransactions"]) {
    if (!(name in body)) continue;
    const rows=body[name];
    if (!validTransactions(rows) || new Set(rows.map(r=>r.ticker)).size>1000) return false;
  }
  return true;
}

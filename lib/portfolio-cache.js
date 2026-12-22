import { createHash } from "node:crypto";
import { marketDayKey } from "../src/lib/marketDay.js";

// Keep ledger order (including same-day ties), instrument classification and
// the entire event payload. The short-lived Redis keys never contain raw rows.
export function portfolioDigest(...inputs) {
  return createHash("sha256").update(JSON.stringify([marketDayKey(), ...inputs])).digest("hex");
}

import { mergePositions } from "./mergePositions.js";
import { providerKey } from "../../lib/import-identity.js";
import { validateImportedTaxLinks } from "./taxLinkGuards.js";

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// An automatic retry cannot guess the intended units after a new split,
// or reconcile two different edits to the same trade or income payment.
export function mergeLedger({base,next,server}) {
  const trades=mergePositions(base.transactions,next.transactions,server.transactions);
  const reasons=[...trades.conflicts];
  let bondIncome=server.bondIncome;
  if (!same(base.bondIncome,next.bondIncome)) {
    if (same(base.bondIncome,server.bondIncome)) bondIncome=next.bondIncome;
    else if (!same(next.bondIncome,server.bondIncome)) reasons.push("Income changed on both devices");
  }
  if (!same(base.splitEvents,server.splitEvents)) reasons.push("Split history changed");
  const links=validateImportedTaxLinks(trades.merged);
  if (links) reasons.push(links);
  const ids=trades.merged.map(providerKey).filter(Boolean);
  if (new Set(ids).size!==ids.length) reasons.push("Duplicate provider IDs");
  const changes=trades.changes;
  if (!same(base.bondIncome,server.bondIncome)) changes.push("Income");
  return {transactions:trades.merged,bondIncome,reasons,changes};
}

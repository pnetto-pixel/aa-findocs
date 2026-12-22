const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Three-way merge: keep unrelated remote edits, including new positions.
// Ask before replacing a field edited in both copies.
export function mergePositions(base, draft, remote) {
  const byId=rows=>new Map(rows.map(h=>[h.id,h]));
  const old=byId(base), ours=byId(draft), latest=byId(remote);
  const conflicts=[], changes=[], merged=[];
  for (const id of new Set([...latest.keys(),...ours.keys(),...old.keys()])) {
    const a=old.get(id), b=ours.get(id), c=latest.get(id);
    const label=(a||b||c).ticker;
    if (!same(a,c)) changes.push(label);
    if (same(a,b) || same(b,c)) { if (c) merged.push(c); continue; }
    if (same(a,c)) { if (b) merged.push(b); continue; }
    if (!a || !b || !c) {
      conflicts.push(label+" (added or removed)");
      if (b) merged.push(b);
      continue;
    }
    const result={...c};
    for(const k of new Set([...Object.keys(a),...Object.keys(b)])) {
      if (same(a[k],b[k])) continue;
      if (!same(a[k],c[k]) && !same(b[k],c[k])) conflicts.push(label+" · "+k);
      if (k in b) result[k]=b[k];
      else delete result[k];
    }
    merged.push(result);
  }
  return {merged,changes,conflicts};
}

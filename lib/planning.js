import { randomUUID } from 'node:crypto';
import { compareAndSet } from './redis-compare-and-set.js';
import { EMPTY_PLAN, isPlan } from './planning-schema.js';

const validRevision = value => typeof value === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const fits = plan => Buffer.byteLength(JSON.stringify(plan), 'utf8') <= 1_000_000;

export function isPlanningRecord(value) {
  return !!value && Object.keys(value).length === 2 && validRevision(value.revision) &&
    isPlan(value.plan) && fits(value.plan);
}

// Called by the authenticated contributions-history multiplexer.
export async function handlePlanning(req, res, auth, redis) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!auth?.ok || typeof auth.storageKey !== 'string' || !auth.storageKey.endsWith(':holdings')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!['GET', 'PUT'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const key = auth.storageKey.replace(/:holdings$/, ':planning');
  const body = req.body;
  if (req.method === 'PUT') {
    if (!body || Object.keys(body).length !== 2 ||
        (body.expectedRevision !== null && !validRevision(body.expectedRevision)) || !isPlan(body.plan)) {
      return res.status(400).json({ error: 'A valid plan and expected revision are required.' });
    }
    if (!fits(body.plan)) return res.status(413).json({ error: 'The plan is too large.' });
    // Allow for all user time zones. Future entries are projections, not cash flows.
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    if (Object.entries(body.plan.months).some(([month, entry]) =>
      month > tomorrow.slice(0, 7) || entry.flows.some(flow => flow.date > tomorrow))) {
      return res.status(400).json({ error: 'Future entries are not supported.' });
    }
  }
  try {
    const raw = await redis.get(key);
    const current = raw === null ? { revision: null, plan: EMPTY_PLAN } : JSON.parse(raw);
    if (raw !== null && !isPlanningRecord(current)) {
      return res.status(503).json({ error: 'Stored plan unavailable.' });
    }
    if (req.method === 'GET') return res.status(200).json(current);
    const next = { revision: randomUUID(), plan: body.plan };
    if (body.expectedRevision !== current.revision ||
        !(await compareAndSet(redis, key, raw, JSON.stringify(next)))) {
      return res.status(409).json({ error: 'The plan changed. Reload before saving.' });
    }
    return res.status(200).json(next);
  } catch {
    return res.status(503).json({ error: 'Planning storage unavailable.' });
  }
}

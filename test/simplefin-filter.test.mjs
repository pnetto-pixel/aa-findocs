// Run: node --experimental-test-module-mocks test/simplefin-filter.test.mjs
import { strict as assert } from 'node:assert';
import { mock, test, after } from 'node:test';
import { fidelityOnlyPayload, simplefinLastError } from '../lib/simplefin-filter.js';
import { mapSimplefinPayload } from '../lib/simplefin-map.js';

const otherWarnings = [
  'Connection to Advancial Federal Credit Union may need attention. Auth required',
  'Connection to Apple Card (Updated Monthly) may need attention. Auth required',
];
const fidelityWarning = 'Connection to Fidelity Investments may need attention. Auth required';
const globalWarning = 'Requested date range exceeds limit of 90 days and was capped';

test('screenshot warnings disappear in fresh and legacy error formats', () => {
  assert.equal(simplefinLastError(otherWarnings), null);
  assert.equal(simplefinLastError(otherWarnings.join('; ')), null);
});

test('mixed warnings keep Fidelity, global and unknown failures', () => {
  const messages = [...otherWarnings, fidelityWarning, globalWarning, 'Unknown upstream warning'];
  const expected = [fidelityWarning, globalWarning, 'SimpleFin reported a warning. Check the connection before importing.'].join('; ');
  assert.equal(simplefinLastError(messages), expected);
  assert.equal(simplefinLastError(messages.join('; ')), expected);
  assert.equal(simplefinLastError('SimpleFin returned HTTP 401'), 'SimpleFin returned HTTP 401');
  assert.equal(simplefinLastError('SimpleFin request timed out'), 'SimpleFin request timed out');
  assert.equal(simplefinLastError('Connection to Apple Card failed unexpectedly'), 'SimpleFin reported a warning. Check the connection before importing.');
});

test('missing errors and accounts are safe', () => {
  assert.equal(simplefinLastError(null), null);
  assert.deepEqual(fidelityOnlyPayload(null), { accounts: [], errors: [] });
});

test('non-Fidelity accounts are dropped before any financial fields are read', () => {
  const other = {
    org: { name: 'Apple Card', domain: 'apple.com' },
    name: 'Fidelity named account at an unrelated institution',
    get holdings() { throw new Error('unrelated holdings accessed'); },
    get transactions() { throw new Error('unrelated transactions accessed'); },
  };
  const fidelity = { id: 'fidelity', org: { domain: 'fidelity.com' }, 'available-balance': '100', holdings: [], transactions: [] };
  const payload = fidelityOnlyPayload({ accounts: [other, null, { name: 'Fidelity' }, fidelity], errors: otherWarnings });
  assert.deepEqual(payload.accounts, [fidelity]);
  const mapped = mapSimplefinPayload(payload);
  assert.equal(mapped.balanceCandidates.length, 1);
  for (const key of ['transactions', 'bondIncome', 'unmapped', 'bondHoldings']) assert.deepEqual(mapped[key], []);
  assert.deepEqual(mapped.seenTradeSourceIds, []);
});

// Exercise the real endpoint with synthetic auth, storage and upstream data.
let stored;
let ledger = null;
let feedOwner = true;
const redis = {
  async get(key) { return key.endsWith(':fidelity-pending') ? stored : ledger; },
  async eval(script, count, key, ...args) {
    const [previous, next] = count === 2 ? [args[1], args[3]] : args;
    if (count === 2 && (ledger ?? "") !== args[2]) return 0;
    if ((stored ?? "") !== previous) return 0;
    stored = next;
    return 1;
  },
};
mock.module('../lib/auth.js', { namedExports: { authenticate: async () => ({ ok: true, admin: true, feedOwner, storageKey: 'test:holdings' }) } });
mock.module('../lib/redis.js', { namedExports: { getRedis: () => redis } });
const { default: handler } = await import('../api/fidelity-pending.js');
const originalFetch = globalThis.fetch;
const originalUrl = process.env.SIMPLEFIN_ACCESS_URL;
after(() => {
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.SIMPLEFIN_ACCESS_URL;
  else process.env.SIMPLEFIN_ACCESS_URL = originalUrl;
});

async function request(method, query = {}, expectedStatus = 200, data) {
  let status;
  let body;
  await handler({ method, query, body: data }, {
    status(value) { status = value; return this; },
    json(value) { body = value; return this; },
  });
  assert.equal(status, expectedStatus);
  return body;
}

test('GET, status and throttled sync remove old warnings without fetching', async () => {
  globalThis.fetch = async () => { throw new Error('must not fetch'); };
  stored = JSON.stringify({ lastError: otherWarnings.join('; '), lastSyncAttempt: new Date().toISOString() });
  for (const [method, query] of [['GET', {}], ['GET', { resource: 'status' }], ['POST', { resource: 'sync' }]]) {
    const response = await request(method, query);
    assert.equal(response.lastError, null);
  }
});

test('status preserves Fidelity and transport errors in old stored metadata', async () => {
  for (const error of [fidelityWarning, 'SimpleFin returned HTTP 401', 'SimpleFin request timed out']) {
    stored = JSON.stringify({ lastError: [...otherWarnings, error].join('; ') });
    assert.equal((await request('GET', { resource: 'status' })).lastError, error);
  }
});

test('fresh sync stores only Fidelity data and relevant errors', async () => {
  process.env.SIMPLEFIN_ACCESS_URL = 'https://test:synthetic@example.com/simplefin';
  for (const errors of [otherWarnings, [...otherWarnings, fidelityWarning, globalWarning]]) {
    stored = null;
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ errors, accounts: [
      { id: 'other', org: { name: 'Apple Card' }, 'available-balance': '9999', holdings: [{ symbol: '', description: 'PERSONAL BOND', market_value: '9999' }], transactions: [{ id: 'personal', posted: 1752900000, amount: '15', description: 'DIVIDEND RECEIVED EXAMPLE (AAPL) (Cash)' }] },
      { id: 'fidelity', org: { name: 'Fidelity Investments' }, 'available-balance': '100', holdings: [], transactions: [] },
    ] }) });
    const response = await request('POST', { resource: 'sync', force: '1' });
    const pending = JSON.parse(stored);
    assert.equal(response.lastError, simplefinLastError(errors));
    assert.equal(pending.lastError, response.lastError);
    assert.equal(pending.balanceCandidates.length, 1);
    assert.equal(pending.balanceCandidates[0].accountId, 'fidelity');
    for (const key of ['transactions', 'bondIncome', 'unmapped', 'bondHoldings']) assert.deepEqual(pending[key], []);
    assert.equal(stored.includes('PERSONAL'), false);
  }
});

test("a non-owner admin cannot read, mutate or sync the feed", async () => {
  feedOwner = false;
  try {
    await request("GET", { resource: "status" }, 403);
    await request("POST", { resource: "sync" }, 403);
    await request("GET", {}, 403);
    await request("PUT", {}, 403);
  } finally { feedOwner = true; }
});

test("stale queue edits must reload and confirmed bindings survive a clear", async () => {
  stored = null;
  const saved = await request("PUT", {}, 200, { expectedRevision: null, bondBindings: { synthetic: "AAA" } });
  await request("PUT", {}, 409, { expectedRevision: null, transactions: [] });
  await request("DELETE", {}, 200, { expectedRevision: saved.revision });
  assert.deepEqual((await request("GET")).bondBindings, { synthetic: "AAA" });
});

test("a partial book or a concurrent transaction change leaves the original queue untouched", async () => {
  process.env.SIMPLEFIN_ACCESS_URL = "https://test:synthetic@example.com/simplefin";
  const queue = JSON.stringify({revision:"original"});
  stored = queue;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    ledger = JSON.stringify({transactions:[],savedAt:"2026-05-01T00:00:00.000Z"});
    return {ok:true,json:async()=>({accounts:[],errors:[]})};
  };
  try {
    ledger = JSON.stringify({transactions:[],bondIncome:"partial"});
    await request("POST", {resource:"sync",force:"1"}, 503);
    assert.equal(requests,0);
    ledger = JSON.stringify({transactions:[]});
    await request("POST", {resource:"sync",force:"1"}, 409);
    assert.equal(requests,1);
    assert.equal(stored,queue);
  } finally { ledger = null; }
});

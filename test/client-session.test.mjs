import test from "node:test";
import assert from "node:assert/strict";
import { beginSession, endSession, apiFetch } from "../src/lib/apiClient.js";
import { mergeLedger } from "../src/lib/mergeLedger.js";

const login = id => beginSession({ accountId: id, context: "tab-" + id });
const path = "/api/transactions";

test("concurrent reads use independent responses and a write invalidates the shared book", async t => {
  t.after(endSession);
  login("one");
  const send = t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(options.headers.get("x-portfolio-context"), "tab-one");
    assert.equal(options.cache, "no-store");
    return Response.json({ revision: send.mock.callCount() });
  });
  const [first, second] = await Promise.all([apiFetch(path), apiFetch(path)]);
  assert.deepEqual(await first.json(), await second.json());
  assert.equal(send.mock.callCount(), 1);
  await apiFetch(path, { method: "PUT" });
  await apiFetch(path);
  assert.equal(send.mock.callCount(), 3);
});

test("a late read from a previous account cannot replace the new book", async t => {
  t.after(endSession);
  let signal, finish;
  t.mock.method(globalThis, "fetch", (_, options) => {
    if (options.headers.get("x-portfolio-context") === "tab-two") return Response.json({ id: "new" });
    signal = options.signal;
    return new Promise(resolve => { finish = resolve; });
  });
  login("one");
  const late = apiFetch(path);
  endSession();
  assert.equal(signal.aborted, true);
  login("two");
  const next = await apiFetch(path);
  finish(Response.json({ id: "old" }));
  await assert.rejects(late, /Session changed/);
  assert.deepEqual(await next.json(), { id: "new" });
  assert.deepEqual(await (await apiFetch(path)).json(), { id: "new" });
});

test("lost access clears the session even when a cached ledger exists", async t => {
  t.after(endSession);
  for (const status of [401, 403]) {
    login("one");
    const fetchMock = t.mock.method(globalThis, "fetch", async url =>
      url === path ? Response.json({}) : new Response(null, { status }));
    await apiFetch(path);
    assert.equal((await apiFetch("/api/holdings")).status, status);
    await assert.rejects(apiFetch(path), /Session ended/);
    assert.equal(fetchMock.mock.callCount(), 2);
    fetchMock.mock.restore();
  }
});

test("merge combines unrelated edits but signals shared fields, splits and changed income", () => {
  const trade = { id: "a", ticker: "AAA", qty: 2, price: 100 };
  const base = { transactions: [trade], splitEvents: [], bondIncome: [] };
  const next = { ...base, transactions: [{ ...trade, price: 110 }] };
  const server = { ...base, transactions: [{ ...trade, qty: 3 }] };
  const result = mergeLedger({ base, next, server });
  assert.deepEqual(result.transactions, [{ ...trade, qty: 3, price: 110 }]);
  assert.deepEqual(result.reasons, []);
  server.transactions[0].price = 90;
  server.splitEvents = [{ ticker: "AAA" }];
  server.bondIncome = [{ amount: 1 }];
  next.bondIncome = [{ amount: 2 }];
  const conflict = mergeLedger({ base, next, server });
  assert.deepEqual(conflict.reasons, ["AAA · price", "Income changed on both devices", "Split history changed"]);
});

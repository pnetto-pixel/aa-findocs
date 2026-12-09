import { strict as assert } from 'node:assert';
import Papa from 'papaparse';
import { parseCSVOrPaste, parseRow } from '../src/lib/parsing.js';

const csv = Papa.unparse([
  { id: 'buy-1', date: '2026-01-01', side: 'buy', ticker: 'ABC', qty: 3, price: 10, assetClass: 'Stocks', fee: 0, harvestSale: '', harvestLots: '', harvestRebuySaleId: '' },
  { id: 'sell-1', date: '2026-02-01', side: 'sell', ticker: 'ABC', qty: 2, price: 8, assetClass: 'Stocks', fee: 1, harvestSale: true, harvestLots: JSON.stringify([{ buyId: 'buy-1', qty: 2 }]), harvestRebuySaleId: '' },
  { id: 'buy-2', date: '2026-03-05', side: 'buy', ticker: 'ABC', qty: 2, price: 8, assetClass: 'Stocks', fee: 0, harvestSale: '', harvestLots: '', harvestRebuySaleId: 'sell-1' },
]);
const results = parseCSVOrPaste(csv).rows.map(row => parseRow(row));
assert.ok(results.every(r => r.ok));
assert.equal(results[0].tx.id, 'buy-1');
assert.equal(results[1].tx.harvestSale, true);
assert.deepEqual(results[1].tx.harvestLots, [{ buyId: 'buy-1', qty: 2 }]);
assert.equal(results[2].tx.harvestRebuySaleId, 'sell-1');
const invalid = parseRow({ date: '2026-01-01', side: 'sell', ticker: 'ABC', qty: 1, price: 1, harvestLots: 'not-json' });
assert.equal(invalid.ok, false);
assert.match(invalid.errors.join(' '), /harvestLots/);
const legacy = parseRow({ date: '2026-01-01', side: 'buy', ticker: 'ABC', qty: 1, price: 1 });
assert.ok(legacy.ok && legacy.tx.id);

const linkedCsv = Papa.unparse([{ date: '2026-03-05', side: 'buy', ticker: 'ABC', qty: 3, price: 8,
  harvestRebuySaleIds: JSON.stringify(['sale-1', 'sale-2', 'sale-3']) }]);
assert.deepEqual(parseRow(parseCSVOrPaste(linkedCsv).rows[0]).tx.harvestRebuySaleIds, ['sale-1', 'sale-2', 'sale-3']);
assert.match(parseRow({ date: '2026-01-01', side: 'buy', ticker: 'ABC', qty: 1, price: 1,
  harvestRebuySaleIds: '{"not":"an array"}' }).errors.join(' '), /expected a JSON array/);

const bondCsv = Papa.unparse([{ date: '2026-03-05', side: 'buy', ticker: '949764WE0', qty: 1, price: 1000,
  assetClass: 'Bank Bonds', notes: '', couponRate: 4.25, maturityDate: '2030-07-08', shortName: 'EXAMPLE CD', source: 'simplefin' }]);
const bond = parseRow(parseCSVOrPaste(bondCsv).rows[0]).tx;
assert.equal(bond.notes, '');
assert.equal(bond.couponRate, 4.25);
assert.equal(bond.maturityDate, '2030-07-08');
assert.equal(bond.shortName, 'EXAMPLE CD');
assert.equal(bond.source, 'simplefin');
console.log('harvest and bond CSV roundtrip tests passed');

import { test, mock, after } from 'node:test';
import assert from 'node:assert/strict';
import { reconcileDividendPayments } from '../lib/dividend-reconciliation.js';
const api = (date,totalReceived=15,ticker='JPM') => ({date,totalReceived,ticker,source:'api',incomeType:'dividend'});
const broker = (date,totalReceived=15,ticker='JPM') => ({...api(date,totalReceived,ticker),source:'fidelity'});
test('weekend/month/year boundary duplicates prefer exact broker cash and date', () => {
 for (const [estimated,actual] of [['2026-10-31','2026-11-02'],['2026-11-02','2026-10-31'],['2026-12-31','2027-01-02']]) {
  const credit=broker(actual);const input=[api(estimated),credit];
  assert.deepEqual(reconcileDividendPayments(input), {events:[credit],matchedCount:1});assert.equal(input.length,2);
 }
});
test('different amounts, tickers, months far apart and taxes are preserved', () => {
 const input=[api('2026-10-31',20),api('2026-10-31',15,'XYZ'),api('2026-10-20'),{...api('2026-10-31'),incomeType:'tax'},broker('2026-11-02')];
 assert.deepEqual(reconcileDividendPayments(input),{events:input,matchedCount:0});
});
test('cent tolerance, combined account credits and one-to-one closest matching', () => {
 const credits=[broker('2026-11-02',10),broker('2026-11-02',5)];
 const input=[api('2026-10-30'),api('2026-10-31',15.01),...credits];
 const result=reconcileDividendPayments(input);assert.equal(result.matchedCount,1);assert.deepEqual(result.events,[input[0],...credits]);
 assert.equal(reconcileDividendPayments([api('2026-10-31',15.02),broker('2026-11-02')]).matchedCount,0);
});

mock.module('../lib/auth.js',{namedExports:{authenticate:async()=>({ok:true,storageKey:'test:holdings'})}});
const writes=[];
const payDates = new Map([
 ['dividends:paydates:v1:JPM', [{exDate:'2026-10-01',payDate:'2026-10-31'}]],
]);
const histories = new Map();
mock.module('../lib/redis.js',{namedExports:{getRedis:()=>({
 get: async key => payDates.has(key) ? JSON.stringify(payDates.get(key)) : null,
 set: async (...args) => writes.push(args),
 hgetall: async key => histories.get(key) || {},
 hset: async (key, rows) => histories.set(key, {...histories.get(key), ...rows}),
})}});
const {default:handler}=await import('../api/dividends.js');
const originalFetch=globalThis.fetch;
after(()=>globalThis.fetch=originalFetch);
test('endpoint JPM 31-Oct / 2-Nov returns one actual credit; futures and unrelated past payouts survive', async () => {
 globalThis.fetch=async url=>{assert.match(url,/query2.finance.yahoo.com/);return {ok:true,json:async()=>({chart:{result:[{events:{dividends:{one:{date:Date.parse('2026-10-01T12:00:00Z')/1000,amount:1.5}}}}]}})}};
 const request=async(todayISO,bondIncome)=>{let status,body;await handler({method:'POST',body:{transactions:[{id:'buy',ticker:'JPM',side:'buy',date:'2020-01-01',qty:10,assetClass:'Stocks'}],bondIncome,todayISO}},{status(s){status=s;return this},json(b){body=b;return this}});assert.equal(status,200);return body};
 const income=[{kind:'dividend',date:'2026-11-02',ticker:'JPM',amount:15,source:'simplefin'}];
 const result=await request('2026-11-02',income);assert.equal(result.events.length,1);assert.equal(result.events[0].source,'fidelity');assert.equal(result.events[0].date,'2026-11-02');assert.equal(result.events[0].totalReceived,15);assert.equal(result.meta.crossMonthPaymentsReconciled,1);assert.match(writes.at(-1)[0],/:dividends:v19:/);
 const prior=await request('2026-10-31',income);assert.equal(prior.events.length,1);assert.equal(prior.events[0].date,'2026-10-31');assert.equal(prior.events[0].source,'api');
 const different=await request('2026-11-02',[{...income[0],amount:30}]);assert.equal(different.events.length,2);
});

test('shared client cache ignores old duplicated responses and refreshes all consumers', async () => {
 const originalStorage=globalThis.localStorage;
 const store=new Map();globalThis.localStorage={get length(){return store.size},key:i=>[...store.keys()][i],getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)};
 try {
  const {beginSession}=await import("../src/lib/apiClient.js");
  const auth={context:"session",accountId:"a"}; beginSession(auth);
  const {divCacheHash,getDivCacheEntry,fetchDividendsCached}=await import('../src/lib/dividendsCache.js');
  const transactions=[],bondIncome=[],day='2026-11-02';const hash=divCacheHash({transactions,bondIncome,day,accountId:auth.accountId});
  store.set('divCache:v1:'+hash,JSON.stringify({cachedAt:day,data:{events:[api('2026-10-31'),broker(day)]}}));
  assert.equal(getDivCacheEntry(hash),null);
  globalThis.fetch=async()=>({ok:true,json:async()=>({events:[broker(day)]})});
  const result=fetchDividendsCached({auth,transactions,bondIncome,todayISO:day});assert.equal(result.cached,null);
  assert.equal((await result.fresh).events.length,1);assert.equal(getDivCacheEntry(hash).events.length,1);assert.equal(store.size,1);
 } finally { if(originalStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=originalStorage; }
});

test('TFLO keeps both December payments through a cold pay-date cache and a provider outage', async () => {
 const key = 'dividends:paydates:v1:TFLO';
 let payouts = [
  {exDate:'2025-12-01',payDate:'2025-12-04',amount:0.3392},
  {exDate:'2025-12-19',payDate:'2025-12-24',amount:0.3442},
 ];
 payDates.set(key, payouts);
 let yahooAvailable = true;
 globalThis.fetch = async url => {
  const dividends = Object.fromEntries(payouts.map(({exDate, amount}) => [exDate, {
   date: Date.parse(exDate + 'T12:00:00Z') / 1000, amount,
  }]));
  return url.includes('query2.finance.yahoo.com') && yahooAvailable
   ? {ok:true,json:async()=>({chart:{result:[{events:{dividends}}]}})} : {ok:false};
 };
 const request = async (todayISO, qty = 100, bondIncome = []) => {
  let result;
  await handler({method:'POST',body:{todayISO,bondIncome,transactions:[
   {ticker:'TFLO',side:'buy',date:'2025-10-01',qty,assetClass:'Bonds'},
  ]}},{status(code){assert.equal(code,200);return this},json(body){result=body;return this}});
  return result;
 };
 const payments = result => result.events.map(event => [event.date,event.totalReceived]);
 const expected = [['2025-12-04',33.92],['2025-12-24',34.42]];
 assert.deepEqual(payments(await request('2026-12-23')), expected);
 payDates.delete(key);
 assert.deepEqual(payments(await request('2026-12-24')), expected);
 payouts = [{...payouts[0],exDate:'2025-12-02'}, payouts[1]];
 payDates.set(key, payouts);
 assert.deepEqual(payments(await request('2026-12-25')), expected);
 yahooAvailable = false;
 const retained = await request('2026-12-26');
 assert.deepEqual(payments(retained), expected);
 assert.equal(retained.meta.historyUnavailableTickers, 1);
 assert.equal(retained.meta.retainedHistoricalPayments, 2);
 assert.equal(writes.at(-1).at(-1), 300);
 assert.deepEqual(payments(await request('2026-12-26',50)), [['2025-12-04',16.96],['2025-12-24',17.21]]);
 const imported = expected.map(([date, amount]) => ({kind:'dividend',date,ticker:'TFLO',amount}));
 const exact = await request('2026-12-26',50,imported);
 assert.deepEqual(payments(exact), expected);
 assert.ok(exact.events.every(event => event.source === 'fidelity'));
});

test('previous month coverage ignores unrelated dates and cold cache, but flags plausible missing payments', async () => {
 const request = async ({exDate, bondIncome = [], todayISO = '2026-12-02', fail = false, buyDate = '2026-10-01'}) => {
  globalThis.fetch = async url => {
   if (!url.includes('query2.finance.yahoo.com') || fail) return {ok:false};
   return {ok:true,json:async()=>({chart:{result:[{events:{dividends:{
    one:{date:Date.parse(exDate+'T12:00:00Z')/1000,amount:1.5}
   }}}]}})};
  };
  let result;
  await handler({method:'POST',body:{todayISO,bondIncome,transactions:[
   {id:'buy',ticker:'XYZ',side:'buy',date:buyDate,qty:10,assetClass:'Stocks'}
  ]}},{status(code){assert.equal(code,200);return this},json(body){result=body;return this}});
  return result.meta;
 };
 const december = await request({exDate:'2026-12-01'});
 assert.equal(december.payDatesWarm,false);
 assert.deepEqual(december.previousMonthCoverage,{month:'2026-11',complete:true,pending:[]});
 const november = await request({exDate:'2026-11-08'});
 assert.deepEqual(november.previousMonthCoverage,{month:'2026-11',complete:false,pending:[{ticker:'XYZ',exDates:['2026-11-08'],historyUnavailable:false}]});
 assert.equal(writes.at(-1).at(-1),300);
 const paid = await request({exDate:'2026-11-08',bondIncome:[
  {kind:'dividend',date:'2026-11-15',ticker:'XYZ',amount:15}
 ]});
 assert.equal(paid.previousMonthCoverage.complete,true);
 assert.deepEqual((await request({fail:true})).previousMonthCoverage,{
  month:'2026-11',complete:false,pending:[{ticker:'XYZ',exDates:[],historyUnavailable:true}]
 });
 assert.equal((await request({fail:true,buyDate:'2026-12-01'})).previousMonthCoverage.complete,true);
 const decemberKey = writes.at(-1)[0];
 assert.equal((await request({todayISO:'2027-01-02',fail:true,buyDate:'2026-12-01'})).previousMonthCoverage.month,'2026-12');
 assert.notEqual(writes.at(-1)[0],decemberKey);
});

test('one broker credit replaces one payment and leaves the second of the month', () => {
 const first=api('2025-12-04',33.92,'TFLO'), second=api('2025-12-24',34.40,'TFLO'), credit=broker('2025-12-24',34.42,'TFLO');
 assert.deepEqual(reconcileDividendPayments([first,second,credit]).events,[first,credit]);
 const both=[broker('2025-12-04',33.92,'TFLO'),credit];
 assert.deepEqual(reconcileDividendPayments([first,second,...both]).events,both);
 // Same payment posted across the month boundary with a different share count.
 const credits=[broker('2026-11-30',14),broker('2026-12-24',16)];
 assert.deepEqual(reconcileDividendPayments([api('2026-12-01',15),api('2026-12-24',16),...credits]).events,credits);
 // Regular and special dividends paid together, credited in a single line.
 const combined=broker('2026-12-24',20);
 assert.deepEqual(reconcileDividendPayments([api('2026-12-24',15),api('2026-12-24',5),combined]).events,[combined]);
});

const dividendRequest = async ({ticker='XYZ', exDates=[], amount=1, bondIncome=[], todayISO='2026-12-25', trades, yahoo, polygon}) => {
 const calls={yahoo:[],polygon:0};
 globalThis.fetch = async url => {
  if (url.includes('query2.finance.yahoo.com')) {
   calls.yahoo.push(url);
   if (yahoo) return yahoo;
   return {ok:true,json:async()=>({chart:{result:[{events:exDates.length?{dividends:Object.fromEntries(exDates.map(d=>[d,{date:Date.parse(d+'T14:30:00Z')/1000,amount}]))}:{}}]}})};
  }
  if (url.includes('polygon') && polygon) { calls.polygon++; return {ok:true,json:async()=>({results:polygon.map(([ex_dividend_date,pay_date])=>({ex_dividend_date,pay_date}))})}; }
  return {ok:false,status:403};
 };
 process.env.FINNHUB_API_KEY='test'; if (polygon) process.env.POLYGON_API_KEY='test';
 try {
  let result;
  await handler({method:'POST',body:{todayISO,bondIncome,transactions:trades||[{ticker,side:'buy',date:'2025-01-02',qty:10,assetClass:'Stocks'}]}},
   {status(code){assert.equal(code,200);return this},json(body){result=body;return this}});
  return {...result,calls};
 } finally { delete process.env.FINNHUB_API_KEY; delete process.env.POLYGON_API_KEY; }
};
const none={failed:[],unknown:[],unconfirmed:[],awaiting:[]};

test('tickers that pay nothing, CUSIPs and unknown symbols are not outages', async () => {
 const growth = await dividendRequest({ticker:'AMZN'});
 assert.deepEqual(growth.meta.coverage,none);
 assert.equal(growth.meta.historyUnavailableTickers,0);
 assert.ok(writes.at(-1).at(-1)>300);
 const bond = await dividendRequest({ticker:'91282CCF6'});
 assert.equal(bond.calls.yahoo.length,0); assert.deepEqual(bond.meta.coverage,none);
 const shares = await dividendRequest({ticker:'BRK.B'});
 assert.match(shares.calls.yahoo[0],/\/BRK-B\?/);
 const gone = await dividendRequest({ticker:'GONE',yahoo:{ok:false,status:404}});
 assert.deepEqual(gone.meta.coverage,{...none,unknown:['GONE']}); assert.equal(gone.meta.historyUnavailableTickers,0);
 const outage = await dividendRequest({ticker:'DOWN',yahoo:{ok:false,status:503}});
 assert.deepEqual(outage.meta.coverage,{...none,failed:['DOWN']}); assert.equal(writes.at(-1).at(-1),300);
});

test('entitlement needs a purchase before the ex-date and survives a sale on it', async () => {
 payDates.set('dividends:paydates:v1:XYZ',[{exDate:'2026-12-01',payDate:'2026-12-10'}]);
 const trade=(side,date,qty)=>({ticker:'XYZ',side,date,qty,assetClass:'Stocks'});
 const total=async trades=>(await dividendRequest({exDates:['2026-12-01'],trades})).events.map(e=>e.qtyHeld);
 assert.deepEqual(await total([trade('buy','2026-12-01',10)]),[]);
 assert.deepEqual(await total([trade('buy','2026-11-30',10),trade('sell','2026-12-01',10)]),[10]);
 payDates.delete('dividends:paydates:v1:XYZ');
});

test('undated payments are explained by broker credits, awaited when recent and named when old', async () => {
 const exDates=['2026-03-02','2026-09-01','2026-12-15'];
 const result=await dividendRequest({ticker:'ADR',exDates,bondIncome:[{kind:'dividend',ticker:'ADR',date:'2026-09-20',amount:9}]});
 assert.deepEqual(result.meta.coverage.unconfirmed.map(p=>p.exDate),['2026-03-02']);
 assert.deepEqual(result.meta.coverage.awaiting.map(p=>p.exDate),['2026-12-15']);
 assert.equal(result.meta.payDateUncertainSkipped,1);
 assert.deepEqual(result.events.map(e=>e.totalReceived),[9]);
});

test('a dividend newer than the weekly pay-date cache is looked up at once', async () => {
 payDates.set('dividends:paydates:v1:NEW',[{exDate:'2026-09-01',payDate:'2026-09-10'}]);
 const known=await dividendRequest({ticker:'NEW',exDates:['2026-09-01'],polygon:[]});
 assert.equal(known.calls.polygon,0);
 const fresh=await dividendRequest({ticker:'NEW',exDates:['2026-09-01','2026-12-01'],polygon:[['2026-09-01','2026-09-10'],['2026-12-01','2026-12-10']]});
 assert.equal(fresh.calls.polygon,1);
 assert.deepEqual(fresh.events.map(e=>e.date),['2026-09-10','2026-12-10']);
 assert.deepEqual(fresh.meta.coverage,none);
});

test('known public payments cover a delisted ticker and missing pay dates', async () => {
 const gone = {ok:false,status:404};
 const stor = await dividendRequest({ticker:'STOR',yahoo:gone,trades:[{ticker:'STOR',side:'buy',date:'2021-06-28',qty:100,assetClass:'Real Estate'}]});
 assert.deepEqual(stor.events.map(e=>[e.date,e.totalReceived]),[['2021-07-15',36],['2021-10-15',38.5],['2022-01-18',38.5],['2022-04-15',38.5],['2022-07-15',38.5],['2022-10-17',41]]);
 assert.deepEqual(stor.meta.coverage,none);
 const late = await dividendRequest({ticker:'STOR',yahoo:gone,trades:[{ticker:'STOR',side:'buy',date:'2022-09-29',qty:100,assetClass:'Real Estate'}]});
 assert.deepEqual(late.events,[]);
 const urnm = await dividendRequest({ticker:'URNM',exDates:['2021-12-28'],amount:2.411,trades:[{ticker:'URNM',side:'buy',date:'2021-01-04',qty:20,assetClass:'Stocks'}]});
 assert.deepEqual(urnm.events.map(e=>[e.date,e.totalReceived]),[['2022-01-03',48.22]]);
 assert.deepEqual(urnm.meta.coverage,none);
});

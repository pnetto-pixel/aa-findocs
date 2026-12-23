// Run with: node test/simplefin-map.test.mjs
// Fixtures are synthetic — no real account data. Shapes mirror the real
// SimpleFin payload confirmed by the Fase 0 probe (see
// docs/plans/simplefin-fidelity-feed.md, "Incerteza nº 1").

import { strict as assert } from 'node:assert';
import {
  mapSimplefinPayload,
  isFidelityOrg,
  computeNetQty,
  pruneSemanticallyMatchedTrades,
  mergeStagedTrades,
  tradeDupKey,
} from '../lib/simplefin-map.js';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok  ${name}`);
    passed++;
  } catch (e) {
    console.error(`  FAIL ${name}`);
    console.error(`       ${e.message}`);
    failed++;
  }
}

const FIDELITY_ORG = { name: 'Fidelity Investments', domain: 'fidelity.com' };
const CHASE_ORG = { name: 'Chase', domain: 'chase.com' };

function fidelityAccount(overrides = {}) {
  return {
    id: 'ACT-fidelity-1',
    name: 'Fidelity Brokerage',
    currency: 'USD',
    org: FIDELITY_ORG,
    balance: '125000.00',
    'available-balance': '4321.55',
    'balance-date': 1753000000,
    holdings: [],
    transactions: [],
    ...overrides,
  };
}

console.log('\n— isFidelityOrg —');

await test('matches on org.name containing "fidelity"', () => {
  assert.equal(isFidelityOrg({ name: 'Fidelity Investments', domain: 'example.com' }), true);
});

await test('matches on org.domain containing "fidelity"', () => {
  assert.equal(isFidelityOrg({ name: 'Brokerage Co', domain: 'fidelity.com' }), true);
});

await test('does not match unrelated orgs', () => {
  assert.equal(isFidelityOrg(CHASE_ORG), false);
});

console.log('\n— mapSimplefinPayload: org filter —');

await test('non-Fidelity accounts are fully excluded (no holdings/tx leak)', () => {
  const payload = {
    accounts: [
      fidelityAccount(),
      {
        id: 'ACT-chase-1',
        name: 'Chase Checking',
        org: CHASE_ORG,
        'available-balance': '2000.00',
        holdings: [],
        transactions: [
          { id: 'TX-personal-1', posted: 1752900000, amount: '-45.00', description: 'STARBUCKS PURCHASE' },
        ],
      },
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.unmapped.length, 0);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  // Only the Fidelity account's cash balance should surface.
  assert.equal(out.balanceCandidates.length, 1);
  assert.equal(out.balanceCandidates[0].accountId, 'ACT-fidelity-1');
});

console.log('\n— mapSimplefinPayload: dividend —');

await test('DIVIDEND RECEIVED maps to a dividend bondIncome entry', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-div-1',
            posted: 1752900000,
            amount: '12.34',
            description: 'DIVIDEND RECEIVED APPLE INC (AAPL) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.kind, 'dividend');
  assert.equal(ev.ticker, 'AAPL');
  assert.equal(ev.amount, 12.34);
  assert.equal(ev.source, 'simplefin');
  assert.equal(ev.simplefinId, 'TX-div-1');
  assert.equal(out.unmapped.length, 0);
});

await test('DIVIDEND ... REINVEST is not captured as a dividend', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-reinvest-1',
            posted: 1752900000,
            amount: '-12.34',
            description: 'REINVESTMENT DIVIDEND APPLE INC (AAPL) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 0);
  // Not silently dropped — falls to unmapped since it doesn't match any
  // known exclude category (only EARNED CASH / REINVESTMENT CASH / DISTRIBUTION are purged).
  assert.equal(out.unmapped.length, 1);
});

console.log('\n— mapSimplefinPayload: bond interest —');

await test('INTEREST <issuer> (Cash) maps to an interest bondIncome entry', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-int-1',
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.kind, 'interest');
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.amount, 5.1);
});

await test('"INTEREST as of YYYY-MM-DD ..." prefix is stripped', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-int-2',
            posted: 1752900200,
            amount: '3.00',
            description: 'INTEREST as of 2026-01-15 US TREASURY NOTE (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  assert.equal(out.bondIncome[0].ticker, 'US TREASURY NOTE');
});

console.log('\n— mapSimplefinPayload: bond interest auto-resolution —');

// NOTE: unlike the REDEMPTION_PAYOUT fixture (which carries the bond's full
// "Symbol Description" text, including a type suffix like "CD"), the real
// INTEREST description only ever contains the bare issuer name (see the
// 'INTEREST <issuer> (Cash)' fixture above: ticker === 'WELLS FARGO BANK
// NATL ASSN', no "CD"). So holdings fixtures here intentionally omit any
// type-suffix words in the text before the coupon% too, so shortName lines
// up exactly with the issuer text extracted from the interest description
// (the whole point of the exact-match-after-normalization rule).
const wellsFargoHolding = {
  id: 'HOLD-cd1',
  symbol: '',
  description: 'WELLS FARGO BANK NATL ASSN 4.20000% 07/08/2030',
  market_value: '1010.20',
};

await test('single holding match + known CUSIP in knownBondsByDescKey -> ticker resolves to the real CUSIP', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [wellsFargoHolding],
        transactions: [
          {
            id: 'TX-int-resolved-1',
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([
    ['WELLS FARGO BANK NATL ASSN|4.2|2030-07-08', '949764WE0'],
  ]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.kind, 'interest');
  assert.equal(ev.ticker, '949764WE0');
  assert.equal(ev.descKey, undefined);
});

await test('single holding match but descKey NOT in knownBondsByDescKey -> ticker stays the issuer, descKey hint added', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [wellsFargoHolding],
        transactions: [
          {
            id: 'TX-int-unresolved-1',
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
  // No knownBondsByDescKey passed at all -> mapOneTransaction's default empty Map.
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.descKey, 'WELLS FARGO BANK NATL ASSN|4.2|2030-07-08');
});

await test('0 holding matches -> ticker stays the issuer, no descKey', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'HOLD-cd-other',
            symbol: '',
            description: 'CHASE BANK USA NA 3.75000% 01/01/2029',
            market_value: '500.00',
          },
        ],
        transactions: [
          {
            id: 'TX-int-nomatch-1',
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([
    ['WELLS FARGO BANK NATL ASSN|4.2|2030-07-08', '949764WE0'],
  ]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.descKey, undefined);
});

await test('2+ holding matches (ambiguous issuer) -> ticker stays the issuer, no resolution', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          wellsFargoHolding,
          {
            id: 'HOLD-cd2',
            symbol: '',
            // Same issuer shortName, different coupon/maturity -> two Wells
            // Fargo CDs held in the same account.
            description: 'WELLS FARGO BANK NATL ASSN 5.00000% 03/01/2028',
            market_value: '2000.00',
          },
        ],
        transactions: [
          {
            id: 'TX-int-ambiguous-1',
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([
    ['WELLS FARGO BANK NATL ASSN|4.2|2030-07-08', '949764WE0'],
    ['WELLS FARGO BANK NATL ASSN|5|2028-03-01', '949764XX1'],
  ]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.descKey, undefined);
});

await test('normalization: extra spaces / different case in the issuer text still resolves correctly', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [wellsFargoHolding],
        transactions: [
          {
            id: 'TX-int-norm-1',
            posted: 1752900100,
            amount: '5.10',
            // Extra internal spaces + lowercase, to exercise the normalization
            // (issuer text is uppercased/trimmed by extractTicker already,
            // but internal double-spaces are not collapsed by it).
            description: 'INTEREST wells  fargo bank natl assn (Cash)',
          },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([
    ['WELLS FARGO BANK NATL ASSN|4.2|2030-07-08', '949764WE0'],
  ]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 1);
  assert.equal(out.bondIncome[0].ticker, '949764WE0');
});

console.log('\n— mapSimplefinPayload: bond interest with coupon%/maturity IN the description (jul/2026 real format) —');

// Confirmed with a real user screenshot (jul/2026): the interest description
// is NOT always the bare issuer name assumed above -- it can carry the
// bond's full "Symbol Description" text, coupon% + maturity included, e.g.
// "INTEREST WELLS FARGO BANK NATL ASSN CD 3.95000% 05/08/2029 (Cash)". When
// that's the case, extractBondMeta on the extracted text itself gives an
// exact descKey with no need to cross-reference the account's holdings at
// all -- this is Path 1 in the INTEREST branch (see lib/simplefin-map.js).
const WF_CD_2029 = 'INTEREST WELLS FARGO BANK NATL ASSN CD 3.95000% 05/08/2029 (Cash)';
const WF_CD_2029_DESCKEY = 'WELLS FARGO BANK NATL ASSN CD|3.95|2029-05-08';

await test('(a) full description resolves via knownBondsByDescKey', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-full-1', posted: 1752900100, amount: '19.75', description: WF_CD_2029 },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([[WF_CD_2029_DESCKEY, '949764WE0']]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.kind, 'interest');
  assert.equal(ev.ticker, '949764WE0');
  assert.equal(ev.descKey, undefined);
});

await test('(b) full description resolves via bondBindings (no knownBondsByDescKey entry)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-full-2', posted: 1752900100, amount: '19.75', description: WF_CD_2029 },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    bondBindings: { [WF_CD_2029_DESCKEY]: '  949764we0 ' },
  });
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, '949764WE0'); // trimmed + uppercased
  assert.equal(ev.descKey, undefined);
});

await test('(c) full description does not resolve -> ticker stays full text, descKey is set for a future bind', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-full-3', posted: 1752900100, amount: '19.75', description: WF_CD_2029 },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN CD 3.95000% 05/08/2029');
  assert.equal(ev.descKey, WF_CD_2029_DESCKEY);
});

await test('(d) two bonds from the SAME issuer with different coupon/maturity resolve to their own distinct CUSIPs (the real bug case)', () => {
  const WF_CD_2028 = 'INTEREST WELLS FARGO BANK NATL ASSN CD 5.00000% 03/01/2028 (Cash)';
  const WF_CD_2028_DESCKEY = 'WELLS FARGO BANK NATL ASSN CD|5|2028-03-01';
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-full-4a', posted: 1752900100, amount: '19.75', description: WF_CD_2029 },
          { id: 'TX-full-4b', posted: 1752900200, amount: '25.00', description: WF_CD_2028 },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([
    [WF_CD_2029_DESCKEY, '949764WE0'],
    [WF_CD_2028_DESCKEY, '949764XX1'],
  ]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 2);
  const ev2029 = out.bondIncome.find((e) => e.simplefinId === 'TX-full-4a');
  const ev2028 = out.bondIncome.find((e) => e.simplefinId === 'TX-full-4b');
  assert.equal(ev2029.ticker, '949764WE0');
  assert.equal(ev2028.ticker, '949764XX1');
  assert.notEqual(ev2029.ticker, ev2028.ticker);
});

await test('(e) "INTEREST as of YYYY-MM-DD ..." prefix + full coupon/maturity text still resolves', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-full-5',
            posted: 1752900100,
            amount: '19.75',
            description: 'INTEREST as of 2026-01-15 WELLS FARGO BANK NATL ASSN CD 3.95000% 05/08/2029 (Cash)',
          },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([[WF_CD_2029_DESCKEY, '949764WE0']]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  assert.equal(out.bondIncome.length, 1);
  assert.equal(out.bondIncome[0].ticker, '949764WE0');
});

console.log('\n— mapSimplefinPayload: redemption —');

await test('REDEMPTION PAYOUT maps to a sell transaction at face value', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-redeem-1',
            posted: 1752900300,
            amount: '1000.00',
            description: 'REDEMPTION PAYOUT WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030 (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 1);
  const tx = out.transactions[0];
  assert.equal(tx.side, 'sell');
  assert.equal(tx.assetClass, 'Bank Bonds');
  assert.equal(tx.redemption, true);
  assert.equal(tx.qty, 1); // 1000 / 1000
  assert.equal(tx.price, 1000);
  assert.equal(tx.ticker, 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030');
  assert.equal(tx.simplefinId, 'TX-redeem-1');
  assert.equal(out.unmapped.length, 0);
});

console.log('\n— mapSimplefinPayload: excluded cycles —');

await test('INTEREST EARNED CASH / REINVESTMENT CASH pair is excluded entirely', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-cyc-1',
            posted: 1752900400,
            amount: '0.42',
            description: 'INTEREST EARNED CASH (123456789) (Cash)',
          },
          {
            id: 'TX-cyc-2',
            posted: 1752900500,
            amount: '-0.42',
            description: 'REINVESTMENT CASH (123456789) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('DISTRIBUTION rows are excluded entirely', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-distrib-1',
            posted: 1752900600,
            amount: '-2.10',
            description: 'DISTRIBUTION NUVEEN MUNI FUND (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('ELECTRONIC FUNDS TRANSFER RECEIVED rows are excluded entirely', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-eft-1',
            posted: 1752900650,
            amount: '500.00',
            description: 'Electronic Funds Transfer Received (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 0);
});

console.log('\n— mapSimplefinPayload: unmapped —');

await test('an unrecognized description lands in unmapped, never silently dropped', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-unknown-1',
            posted: 1752900700,
            amount: '-99.00',
            description: 'SOME WEIRD THING NOBODY HAS SEEN (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 1);
  const item = out.unmapped[0];
  assert.equal(item.simplefinId, 'TX-unknown-1');
  assert.equal(item.description, 'SOME WEIRD THING NOBODY HAS SEEN (Cash)');
  assert.equal(item.amount, -99);
  assert.ok(item.reason);
});

await test('YOU BOUGHT is recognized but routed to unmapped (no structured qty/price)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-bought-1',
            posted: 1752900800,
            amount: '-500.00',
            description: 'YOU BOUGHT VANGUARD TOTAL STOCK MKT ETF (VTI) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /qty\/price/);
});

console.log('\n— fund names containing an Action keyword (sep/2026 regression) —');

// Regression: SCHD ("Schwab US DIVIDEND Equity ETF") and NOBL ("ProShares
// S&P 500 DIVIDEND Aristocrats") have "DIVIDEND" in the FUND NAME, so the
// unanchored DIVIDEND_RX claimed their PURCHASES and staged ~$1,000 buys as
// ~$1,000 of dividend income. Reported by the user, sep/2026.
await test('YOU BOUGHT a fund whose NAME contains DIVIDEND is a trade, not income', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-schd-buy', posted: 1755734400, amount: '981.54',
            description: 'YOU BOUGHT SCHWAB STRATEGIC TR US DIVIDEND EQUITY ETF (SCHD) (Cash)' },
          { id: 'TX-nobl-buy', posted: 1755734400, amount: '997.73',
            description: 'YOU BOUGHT PROSHARES TR S&P 500 DIVIDEND ARISTOCRAT (NOBL) (Cash)' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {}, liveTransactions: [] });
  assert.equal(out.bondIncome.length, 0, 'a purchase must never become dividend income');
  // No holdings snapshot here, so they cannot be priced -> unmapped, but as
  // TRADES (the reason proves which branch owned them), never as income.
  assert.equal(out.unmapped.length, 2);
  for (const u of out.unmapped) assert.match(u.reason, /buy\/sell recognized/);
});

await test('a REAL dividend on those same funds still maps to income', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-schd-div', posted: 1755734400, amount: '24.10',
            description: 'DIVIDEND RECEIVED SCHWAB STRATEGIC TR US DIVIDEND EQUITY ETF (SCHD) (Cash)' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {}, liveTransactions: [] });
  assert.equal(out.unmapped.length, 0);
  assert.equal(out.bondIncome.length, 1);
  assert.equal(out.bondIncome[0].ticker, 'SCHD');
  assert.equal(out.bondIncome[0].kind, 'dividend');
  assert.equal(out.bondIncome[0].amount, 24.1);
});

await test('a fund name containing INTEREST/REDEMPTION does not steal its own purchase', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-tflo', posted: 1755734400, amount: '959.98',
            description: 'YOU BOUGHT ISHARES TREASURY FLOATING RA INTEREST RATE ETF (TFLO) (Cash)' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {}, liveTransactions: [] });
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /buy\/sell recognized/);
});

await test('the anchored trade branch is reached even in legacy mode (no netQtyByTicker)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          { id: 'TX-schd-legacy', posted: 1755734400, amount: '981.54',
            description: 'YOU BOUGHT SCHWAB STRATEGIC TR US DIVIDEND EQUITY ETF (SCHD) (Cash)' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload); // no options at all
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /qty\/price/);
});

console.log('\n— mapSimplefinPayload: balance candidates —');

await test('CASH holding is not counted into the Bank Bonds sum', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        'available-balance': '4321.55',
        holdings: [
          { id: 'HOLD-cash', symbol: '', description: 'CASH', market_value: '4321.55' },
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
          {
            id: 'HOLD-cd2',
            symbol: '',
            description: 'US TREASURY NOTE 3.5% 05/15/2028',
            market_value: '985.00',
          },
          { id: 'HOLD-aapl', symbol: 'AAPL', description: 'APPLE INC', market_value: '5000.00' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const cash = out.balanceCandidates.find((c) => c.kind === 'cash');
  const bonds = out.balanceCandidates.find((c) => c.kind === 'bank-bonds');
  assert.ok(cash);
  assert.equal(cash.proposed, 4321.55);
  assert.ok(bonds);
  assert.equal(bonds.proposed, 1010.2 + 985.0);
  assert.equal(cash.accountId, 'ACT-fidelity-1');
  assert.equal(bonds.asOf, cash.asOf);
});

await test('cash falls back to the synthetic CASH holding when available-balance is missing', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        'available-balance': undefined,
        holdings: [{ id: 'HOLD-cash', symbol: '', description: 'CASH', market_value: '777.00' }],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const cash = out.balanceCandidates.find((c) => c.kind === 'cash');
  assert.ok(cash);
  assert.equal(cash.proposed, 777);
});

await test('no Bank Bonds candidate when there are no symbol-less non-cash holdings', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'HOLD-cash', symbol: '', description: 'CASH', market_value: '100.00' },
          { id: 'HOLD-aapl', symbol: 'AAPL', description: 'APPLE INC', market_value: '5000.00' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.balanceCandidates.some((c) => c.kind === 'bank-bonds'), false);
});

await test('a bank-bonds-shaped holding with an invalid market_value is excluded from the sum and surfaced in unmapped, not silently dropped', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'HOLD-cash', symbol: '', description: 'CASH', market_value: '100.00' },
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
          {
            id: 'HOLD-cd-bad',
            symbol: '',
            description: 'BROKEN CD WITH NO MARKET VALUE',
            market_value: null,
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const bonds = out.balanceCandidates.find((c) => c.kind === 'bank-bonds');
  assert.ok(bonds);
  // Only the valid holding counts toward the total.
  assert.equal(bonds.proposed, 1010.2);
  assert.equal(out.unmapped.length, 1);
  const item = out.unmapped[0];
  assert.equal(item.description, 'BROKEN CD WITH NO MARKET VALUE');
  assert.match(item.reason, /market_value/);
  assert.equal(item.accountId, 'ACT-fidelity-1');
});

await test('a Bank Bonds candidate can still surface even when the only symbol-less non-cash holding has an invalid market_value', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'HOLD-cash', symbol: '', description: 'CASH', market_value: '100.00' },
          {
            id: 'HOLD-cd-bad',
            symbol: '',
            description: 'BROKEN CD WITH NO MARKET VALUE',
            market_value: undefined,
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  // No valid bank-bonds holding was found, so no candidate is proposed...
  assert.equal(out.balanceCandidates.some((c) => c.kind === 'bank-bonds'), false);
  // ...but the broken holding is still visible for manual review.
  assert.equal(out.unmapped.length, 1);
  assert.equal(out.unmapped[0].description, 'BROKEN CD WITH NO MARKET VALUE');
});

console.log('\n— mapSimplefinPayload: bondHoldings (item 41 Bond Matching) —');

await test('bond-shaped holdings are extracted into bondHoldings, with descKey when the description parses', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'HOLD-cash', symbol: '', description: 'CASH', market_value: '100.00' },
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
          { id: 'HOLD-aapl', symbol: 'AAPL', description: 'APPLE INC', market_value: '5000.00' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  // CASH and the ticker-backed AAPL holding are not bank-bonds-shaped —
  // excluded from bondHoldings same as from the Bank Bonds balance sum.
  assert.equal(out.bondHoldings.length, 1);
  const h = out.bondHoldings[0];
  assert.equal(h.description, 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030');
  assert.equal(h.marketValue, 1010.2);
  assert.equal(h.descKey, 'WELLS FARGO BANK NATL ASSN CD|4.2|2030-07-08');
  assert.equal(h.couponRate, 4.2);
  assert.equal(h.maturityDate, '2030-07-08');
  assert.equal(h.accountId, 'ACT-fidelity-1');
});

await test('a bond-shaped holding whose description does not parse still appears, with descKey null', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'HOLD-cd-weird',
            symbol: '',
            description: 'SOME UNUSUAL BOND TEXT NO COUPON HERE',
            market_value: '500.00',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondHoldings.length, 1);
  const h = out.bondHoldings[0];
  assert.equal(h.descKey, null);
  assert.equal(h.couponRate, null);
  assert.equal(h.maturityDate, null);
  assert.equal(h.description, 'SOME UNUSUAL BOND TEXT NO COUPON HERE');
});

console.log('\n— bondHoldings auto-bind against knownBondsByDescKey (item 41) —');

// The actual auto-bind loop lives server-side (api/fidelity-pending.js
// handleSync, no network/Redis in this test suite's scope), but its whole
// job is to look up each bondHoldings[i].descKey in knownBondsByDescKey — a
// one-line lookup this test exercises directly against the real
// mapSimplefinPayload output, so a regression in either the descKey format
// (this file) or the CUSIP map format (lib/bond-meta.js) is caught here.
function autoBind(bondHoldings, knownBondsByDescKey) {
  const bindings = {};
  for (const h of bondHoldings) {
    if (!h.descKey) continue;
    const cusip = knownBondsByDescKey.get(h.descKey);
    if (cusip) bindings[h.descKey] = cusip;
  }
  return bindings;
}

await test('auto-bind resolves when descKey matches a known buy CUSIP', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const knownBondsByDescKey = new Map([
    ['WELLS FARGO BANK NATL ASSN CD|4.2|2030-07-08', '949764WE0'],
  ]);
  const bindings = autoBind(out.bondHoldings, knownBondsByDescKey);
  assert.equal(bindings['WELLS FARGO BANK NATL ASSN CD|4.2|2030-07-08'], '949764WE0');
});

await test('no auto-bind when descKey has no match in knownBondsByDescKey', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const knownBondsByDescKey = new Map([
    ['SOME OTHER ISSUER|3|2029-01-01', 'XYZ12345'],
  ]);
  const bindings = autoBind(out.bondHoldings, knownBondsByDescKey);
  assert.equal(Object.keys(bindings).length, 0);
});

await test('no auto-bind attempted for an unparseable holding (descKey null)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'HOLD-weird', symbol: '', description: 'UNUSUAL TEXT NO COUPON', market_value: '500.00' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const knownBondsByDescKey = new Map([['ANYTHING|1|2030-01-01', 'ABC']]);
  const bindings = autoBind(out.bondHoldings, knownBondsByDescKey);
  assert.equal(Object.keys(bindings).length, 0);
});

console.log('\n— bond buy transactions synthesized from holdings (jul/2026) —');

const BOND_DESC = 'WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030';
const BOND_DESCKEY = 'WELLS FARGO BANK NATL ASSN CD|4.2|2030-07-08';

await test('a NEW bond (unknown descKey) becomes a buy with cost = purchase_price x shares', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          // cost = 0.995 * 10000 = 9950; market value is higher (unrealized gain)
          { id: 'H1', symbol: '', description: BOND_DESC, market_value: '10453.00', purchase_price: '0.995', shares: '10000' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 1);
  const b = buys[0];
  // cost = qty * price = purchase_price * shares = 9950 (NOT the market value)
  assert.equal(Math.round(b.qty * b.price * 100) / 100, 9950);
  assert.equal(b.price, 1000);
  assert.equal(b.couponRate, 4.2);
  assert.equal(b.maturityDate, '2030-07-08');
  assert.equal(b.source, 'simplefin');
  assert.equal(b.simplefinId, `sfbond-buy:${BOND_DESCKEY}`);
  // ticker is the deterministic synthetic id (maturity YYYYMMDD + coupon bps)
  assert.equal(b.ticker, '20300708420');
});

await test('cost falls back to market value when purchase_price/shares/cost_basis absent', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'H1', symbol: '', description: BOND_DESC, market_value: '10453.00' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const b = out.transactions.find((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(b.qty * b.price, 10453);
});

await test('cost_basis is used when present and purchase_price/shares are not', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'H1', symbol: '', description: BOND_DESC, market_value: '10453.00', cost_basis: '9800' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const b = out.transactions.find((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(b.qty * b.price, 9800);
});

await test('a KNOWN bond (descKey already owned) is NOT re-created', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'H1', symbol: '', description: BOND_DESC, market_value: '10453.00' },
        ],
      }),
    ],
  };
  const knownBondsByDescKey = new Map([[BOND_DESCKEY, 'CUSIP1234']]);
  const out = mapSimplefinPayload(payload, { knownBondsByDescKey });
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 0);
});

await test('an unparseable bond holding (no coupon/maturity) is skipped, not guessed', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'H1', symbol: '', description: 'UNUSUAL TEXT NO COUPON', market_value: '500.00' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 0);
});

await test('a bond with no/zero market value is skipped', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          { id: 'H1', symbol: '', description: BOND_DESC, market_value: '0' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 0);
});

console.log('\n— computeNetQty —');

await test('sums buy qty and subtracts sell qty per ticker (case-insensitive)', () => {
  const net = computeNetQty([
    { ticker: 'aapl', side: 'buy', qty: 10 },
    { ticker: 'AAPL', side: 'buy', qty: 5 },
    { ticker: 'AAPL', side: 'sell', qty: 3 },
    { ticker: 'MSFT', side: 'buy', qty: 2 },
  ]);
  assert.equal(net.AAPL, 12);
  assert.equal(net.MSFT, 2);
});

await test('ignores rows with no ticker or no qty', () => {
  const net = computeNetQty([{ side: 'buy', qty: 10 }, { ticker: 'AAPL', side: 'buy' }]);
  assert.deepEqual(net, {});
});

await test('beforeDate restricts the sum to strictly-earlier transactions (same-day tx excluded)', () => {
  const net = computeNetQty(
    [
      { ticker: 'AAPL', side: 'buy', qty: 10, date: '2026-08-20' }, // before -> included
      { ticker: 'AAPL', side: 'buy', qty: 12, date: '2026-08-21' }, // same day as beforeDate -> excluded
      { ticker: 'AAPL', side: 'sell', qty: 1, date: '2026-08-22' }, // after -> excluded
    ],
    '2026-08-21'
  );
  assert.equal(net.AAPL, 10);
});

await test('omitting beforeDate preserves the unrestricted (pre-feature) sum', () => {
  const net = computeNetQty([
    { ticker: 'AAPL', side: 'buy', qty: 10, date: '2026-08-20' },
    { ticker: 'AAPL', side: 'buy', qty: 12, date: '2026-08-21' },
  ]);
  assert.equal(net.AAPL, 22);
});

// Sep/2026: this file used to have an entire suite here for
// stockPositionDeltas() -- buy/sell candidates synthesized purely from a
// holdings-snapshot share delta, with no real SimpleFin transaction row
// backing them at all (price = average cost / market value estimate). The
// user decided that kind of estimate is no longer acceptable (see
// lib/simplefin-map.js, the comment above computeNetQty, and the
// reconcileTrades header for the "August case" this enabled) and the
// function was removed along with those tests. `SNAPSHOT_DATE` is kept below
// -- still used by the reconcileTrades holdings-delta fallback tests further
// down, which compare a real trade's date against the snapshot's balance-date
// to prove the transaction's own date wins, not the snapshot's.
const SNAPSHOT_DATE = '2025-07-20'; // matches fidelityAccount()'s default balance-date fixture

// ── INTEREST resolution via bondBindings (jul/2026) ──────────────────────────
// Second resolution source for the INTEREST branch: the descKey -> CUSIP binds
// the user confirmed by picking a CUSIP on a staged interest row. Exists for
// bonds bought before Fidelity dropped the CUSIP from the CSV — their buy rows
// carry no coupon/maturity, so buildKnownBondsByDescKey can never learn them
// and knownBondsByDescKey alone leaves them unresolved forever.
console.log('\n— INTEREST resolution via bondBindings —');

const wfDescKey = 'WELLS FARGO BANK NATL ASSN|4.2|2030-07-08';

function wellsFargoInterestPayload(txId = 'TX-int-bind-1') {
  return {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
        ],
        transactions: [
          {
            id: txId,
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
}

await test('bondBindings resolves the interest ticker when knownBondsByDescKey cannot', () => {
  const out = mapSimplefinPayload(wellsFargoInterestPayload(), {
    bondBindings: { [wfDescKey]: '949764WE0' },
  });
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.kind, 'interest');
  assert.equal(ev.ticker, '949764WE0');
  assert.equal(ev.descKey, undefined);
});

await test('bondBindings value is normalized (trimmed + uppercased)', () => {
  const out = mapSimplefinPayload(wellsFargoInterestPayload(), {
    bondBindings: { [wfDescKey]: '  949764we0 ' },
  });
  assert.equal(out.bondIncome[0].ticker, '949764WE0');
});

await test('knownBondsByDescKey wins over a conflicting bondBindings entry', () => {
  const out = mapSimplefinPayload(wellsFargoInterestPayload(), {
    knownBondsByDescKey: new Map([[wfDescKey, 'FROMBUY01']]),
    bondBindings: { [wfDescKey]: 'FROMBIND1' },
  });
  assert.equal(out.bondIncome[0].ticker, 'FROMBUY01');
});

await test('a bondBindings entry for a different bond leaves the interest unresolved', () => {
  const out = mapSimplefinPayload(wellsFargoInterestPayload(), {
    bondBindings: { 'SOME OTHER BANK|3.5|2029-01-01': '949764WE0' },
  });
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.descKey, wfDescKey);
});

await test('bondBindings is never applied when the issuer matches 2+ holdings (still ambiguous)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'HOLD-cd1',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN 4.20000% 07/08/2030',
            market_value: '1010.20',
          },
          {
            id: 'HOLD-cd2',
            symbol: '',
            description: 'WELLS FARGO BANK NATL ASSN 3.90000% 01/15/2029',
            market_value: '2020.40',
          },
        ],
        transactions: [
          {
            id: 'TX-int-bind-ambiguous',
            posted: 1752900100,
            amount: '5.10',
            description: 'INTEREST WELLS FARGO BANK NATL ASSN (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { bondBindings: { [wfDescKey]: '949764WE0' } });
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.descKey, undefined);
});

await test('omitting bondBindings keeps the pre-feature behavior', () => {
  const out = mapSimplefinPayload(wellsFargoInterestPayload());
  const ev = out.bondIncome[0];
  assert.equal(ev.ticker, 'WELLS FARGO BANK NATL ASSN');
  assert.equal(ev.descKey, wfDescKey);
});

console.log('\n— core-account cash sweep (sep/2026) —');

await test('PURCHASE INTO CORE ACCOUNT is excluded (already inside available-balance)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-sweep-1',
            posted: 1752451200,
            amount: '12405.56',
            description: 'PURCHASE INTO CORE ACCOUNT CASH (315994103) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('REDEMPTION FROM CORE ACCOUNT is excluded too', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-sweep-2',
            posted: 1752451200,
            amount: '11689.24',
            description: 'REDEMPTION FROM CORE ACCOUNT CASH (315994103) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('a REAL bond redemption still becomes a sell (the ^ anchor did not swallow it)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-redeem-1',
            posted: 1752451200,
            amount: '10000.00',
            description: 'REDEMPTION PAYOUT WELLS FARGO BANK NATL ASSN CD 4.20000% 07/08/2030 (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 1);
  assert.equal(out.transactions[0].side, 'sell');
  assert.equal(out.transactions[0].assetClass, 'Bank Bonds');
  assert.equal(out.transactions[0].redemption, true);
  assert.equal(out.unmapped.length, 0);
});

console.log('\n— FEE CHARGED -> tax income (sep/2026) —');

await test('FEE CHARGED with a trailing ticker becomes a kind="tax" bondIncome with a POSITIVE amount', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-fee-1',
            posted: 1752451200,
            amount: '-2.24',
            description: 'FEE CHARGED ITAU UNIBANCO HLDG S A SPON ADR REP PFD (ITUB) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  const ev = out.bondIncome[0];
  assert.equal(ev.kind, 'tax');
  assert.equal(ev.ticker, 'ITUB');
  assert.equal(ev.amount, 2.24); // positive: api/dividends.js filters amount > 0 and negates it itself
  assert.equal(ev.date, '2025-07-14');
  assert.equal(ev.source, 'simplefin');
  assert.equal(ev.simplefinId, 'TX-fee-1');
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('FEE CHARGED whose issuer name contains INTO/other keywords is not stolen by a later branch', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-fee-2',
            posted: 1752451200,
            amount: '-1.13',
            description: 'FEE CHARGED NOVO NORDISK A/S ADR-EACH CNV INTO 1 ORD DKK (NVO) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 1);
  assert.equal(out.bondIncome[0].kind, 'tax');
  assert.equal(out.bondIncome[0].ticker, 'NVO');
  assert.equal(out.bondIncome[0].amount, 1.13);
});

await test('FEE CHARGED with no extractable ticker goes to unmapped, never invented', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-fee-3',
            posted: 1752451200,
            amount: '-9.00',
            description: 'FEE CHARGED ACCOUNT MAINTENANCE',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.bondIncome.length, 0);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /fee charged/i);
});

console.log('\n— trade reconciliation: qty/price reported by the feed (sep/2026, UNVERIFIED path) —');

await test('qty in tx.extra.shares wins: exact qty, price = |amount|/qty, and NO delta candidate for that ticker', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'VTI', shares: '3', purchase_price: '250.00', market_value: '780.00' }],
        transactions: [
          {
            id: 'TX-buy-vti',
            posted: 1752451200,
            amount: '759.16', // real data: BUYS ARRIVE POSITIVE
            description: 'YOU BOUGHT VANGUARD INDEX FUNDS VANGUARD MORNIN... (VTI) (Cash)',
            extra: { shares: '3' },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const vti = out.transactions.filter((t) => t.ticker === 'VTI');
  assert.equal(vti.length, 1);
  assert.equal(vti[0].side, 'buy');
  assert.equal(vti[0].qty, 3);
  assert.equal(vti[0].price, 759.16 / 3);
  assert.equal(vti[0].date, '2025-07-14'); // the REAL trade date, not the snapshot's balance-date
  assert.notEqual(vti[0].date, SNAPSHOT_DATE);
  assert.equal(vti[0].qtyFromFeed, true);
  assert.equal(vti[0].simplefinId, 'TX-buy-vti');
  assert.equal(vti[0].assetClass, 'Stocks');
  // The holdings-diff candidate for the same ticker must be suppressed --
  // the server dedupe cannot catch it (different dates).
  assert.equal(out.transactions.filter((t) => t.derivedFromHoldingsDiff).length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('alternative spellings are recognized (extra.quantity, extra["unit-price"])', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-buy-agg',
            posted: 1752451200,
            amount: '970.45',
            description: 'YOU BOUGHT ISHARES CORE US AGGREGATE BOND ETF (AGG) (Cash)',
            extra: { quantity: 10, 'unit-price': 97.045 },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const agg = out.transactions.filter((t) => t.ticker === 'AGG');
  assert.equal(agg.length, 1);
  assert.equal(agg[0].qty, 10);
  assert.equal(agg[0].price, 970.45 / 10);
  assert.equal(agg[0].assetClass, 'Bonds'); // AGG is a fixed-income ETF
  assert.equal(agg[0].qtyFromFeed, true);
});

await test('price-only in extra derives qty = |amount| / price', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-buy-qqq',
            posted: 1752451200,
            amount: '713.10',
            description: 'YOU BOUGHT INVESCO QQQ TR UNIT SER 1 (QQQ) (Cash)',
            extra: { share_price: '475.40' },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const qqq = out.transactions.filter((t) => t.ticker === 'QQQ');
  assert.equal(qqq.length, 1);
  assert.equal(qqq[0].price, 475.4);
  assert.equal(qqq[0].qty, 713.1 / 475.4);
  assert.equal(qqq[0].qtyFromFeed, true);
});

await test('feed qty beats an available holdings delta, with no duplicate staged', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        // Snapshot says +7 shares vs known qty, but the feed says the trade
        // was 3 shares -- the feed is exact, the delta is not.
        holdings: [{ id: 'H1', symbol: 'VTI', shares: '7', purchase_price: '250.00', market_value: '1800.00' }],
        transactions: [
          {
            id: 'TX-buy-vti-2',
            posted: 1752451200,
            amount: '759.16',
            description: 'YOU BOUGHT VANGUARD INDEX FUNDS (VTI) (Cash)',
            extra: { shares: '3' },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const vti = out.transactions.filter((t) => t.ticker === 'VTI');
  assert.equal(vti.length, 1);
  assert.equal(vti[0].qty, 3);
  assert.equal(vti[0].qtyFromFeed, true);
  assert.equal(out.unmapped.filter((u) => (u.description || '').includes('VTI')).length, 0);
});

await test('a price discrepancy keeps the exact total and retains the reported price only in diagnostics', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-buy-fee',
            posted: 1752451200,
            amount: '1030.00', // total includes a commission
            description: 'YOU BOUGHT STAG INDUSTRIAL INC (STAG) (Cash)',
            extra: { shares: 10, price: 100 },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const stag = out.transactions.find((t) => t.ticker === 'STAG');
  assert.equal(stag.qty, 10);
  assert.equal(stag.price, 103); // derived from the exact total, not the reported 100
  assert.equal(stag.rawFields['extra.price'], 100);
  assert.equal(stag.notes, undefined);
});

console.log('\n— trade reconciliation: holdings-delta fallback (sep/2026) —');

await test('1:1 buy: qty = delta, price = |amount|/qty, date = the transaction date (not the balance-date)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'VNQ', shares: '11', purchase_price: '87.87', market_value: '966.55' }],
        transactions: [
          {
            id: 'TX-buy-vnq',
            posted: 1752451200,
            amount: '966.55',
            description: 'YOU BOUGHT VANGUARD REAL ESTATE ETF (VNQ) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const vnq = out.transactions.filter((t) => t.ticker === 'VNQ');
  assert.equal(vnq.length, 1);
  assert.equal(vnq[0].side, 'buy');
  assert.equal(vnq[0].qty, 11);
  assert.equal(vnq[0].price, 966.55 / 11);
  assert.equal(vnq[0].date, '2025-07-14');
  assert.notEqual(vnq[0].date, SNAPSHOT_DATE);
  assert.equal(vnq[0].assetClass, 'Real Estate');
  assert.equal(vnq[0].simplefinId, 'TX-buy-vnq');
  assert.equal(vnq[0].reconciledFromDelta, true);
  assert.equal(vnq[0].qtyFromFeed, undefined);
  assert.equal(out.unmapped.length, 0);
  // Delta suppression: no approximate holdings-diff candidate for VNQ.
  assert.equal(out.transactions.filter((t) => t.derivedFromHoldingsDiff).length, 0);
});

await test('two trades of the same ticker (XLRE) sharing one delta: NO split -- both go to unmapped (sep/2026, replaces the old proportional split)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'XLRE', shares: '48', purchase_price: '40.88', market_value: '1962.40' }],
        transactions: [
          {
            id: 'TX-xlre-1',
            posted: 1752451200,
            amount: '990.33',
            description: 'YOU BOUGHT SELECT SECTOR SPDR TRUST STATE STREE... (XLRE) (Cash)',
          },
          {
            id: 'TX-xlre-2',
            posted: 1752624000,
            amount: '972.07',
            description: 'YOU BOUGHT SELECT SECTOR SPDR TRUST STATE STREE... (XLRE) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  assert.equal(out.transactions.filter((t) => t.ticker === 'XLRE').length, 0);
  const unmapped = out.unmapped.filter((u) => u.simplefinId === 'TX-xlre-1' || u.simplefinId === 'TX-xlre-2');
  assert.equal(unmapped.length, 2);
  for (const u of unmapped) assert.match(u.reason, /more than one trade for this ticker/);
});

await test('full liquidation: ticker absent from the snapshot + YOU SOLD -> sell of the whole known position, exact price', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [], // DELL is gone from the snapshot entirely
        transactions: [
          {
            id: 'TX-sell-dell',
            posted: 1752451200,
            amount: '12119.75',
            description: 'YOU SOLD DELL TECHNOLOGIES INC CL C (DELL) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: { DELL: 95 } });
  const dell = out.transactions.filter((t) => t.ticker === 'DELL');
  assert.equal(dell.length, 1);
  assert.equal(dell[0].side, 'sell');
  assert.equal(dell[0].qty, 95);
  assert.equal(dell[0].price, 12119.75 / 95);
  assert.equal(dell[0].date, '2025-07-14');
  assert.equal(dell[0].notes, undefined);
  assert.equal(out.unmapped.length, 0);
});

await test('full liquidation listed at exactly 0 shares is reconciled too (closes the old "no market value" hole)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'DELL', shares: '0', market_value: '0' }],
        transactions: [
          {
            id: 'TX-sell-dell-0',
            posted: 1752451200,
            amount: '12119.75',
            description: 'YOU SOLD DELL TECHNOLOGIES INC CL C (DELL) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: { DELL: 95 } });
  const dell = out.transactions.filter((t) => t.ticker === 'DELL');
  assert.equal(dell.length, 1);
  assert.equal(dell[0].qty, 95);
  assert.equal(dell[0].price, 12119.75 / 95);
  // The pre-feature unmapped row ("no market value left to estimate a sell
  // price") must be gone, not duplicated alongside the reconciled sell.
  assert.equal(out.unmapped.length, 0);
});

await test('inconsistent sign (a BUY row against a shrinking position) is not reconciled -- pre-feature behavior preserved', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'AAPL', shares: '6', purchase_price: '100.00', market_value: '600.00' }],
        transactions: [
          {
            id: 'TX-buy-aapl',
            posted: 1752451200,
            amount: '500.00',
            description: 'YOU BOUGHT APPLE INC (AAPL) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: { AAPL: 10 } });
  // The trade row is not reconciled...
  const reconciled = out.transactions.filter((t) => t.reconciledFromDelta || t.qtyFromFeed);
  assert.equal(reconciled.length, 0);
  const u = out.unmapped.filter((x) => x.simplefinId === 'TX-buy-aapl');
  assert.equal(u.length, 1);
  assert.match(u[0].reason, /direction/);
  // No holdings-diff estimate is staged either (that path was removed,
  // sep/2026) -- the row is simply left unresolved.
  assert.equal(out.transactions.filter((t) => t.ticker === 'AAPL').length, 0);
});

await test('mixed buys and sells of the same ticker are not reconciled (more than one row for the ticker -- no split, no guess)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'O', shares: '20', purchase_price: '55.00', market_value: '1200.00' }],
        transactions: [
          { id: 'TX-o-buy', posted: 1752451200, amount: '1130.85', description: 'YOU BOUGHT REALTY INCOME CORP COM (O) (Cash)' },
          { id: 'TX-o-sell', posted: 1752537600, amount: '130.85', description: 'YOU SOLD REALTY INCOME CORP COM (O) (Cash)' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  assert.equal(out.transactions.filter((t) => t.reconciledFromDelta).length, 0);
  assert.equal(out.unmapped.filter((u) => u.simplefinId === 'TX-o-buy').length, 1);
  assert.equal(out.unmapped.filter((u) => u.simplefinId === 'TX-o-sell').length, 1);
  // No holdings-diff estimate either (removed, sep/2026).
  assert.equal(out.transactions.filter((t) => t.ticker === 'O').length, 0);
});

await test('account isolation: a trade in account A never matches a delta in account B', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'ACT-A',
        holdings: [], // no PLD position in this account
        transactions: [
          {
            id: 'TX-buy-pld',
            posted: 1752451200,
            amount: '986.30',
            description: 'YOU BOUGHT PROLOGIS INC. COM (PLD) (Cash)',
          },
        ],
      }),
      fidelityAccount({
        id: 'ACT-B',
        name: 'Fidelity Brokerage 2',
        holdings: [{ id: 'H1', symbol: 'PLD', shares: '9', purchase_price: '109.59', market_value: '986.30' }],
        transactions: [],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  // Account A's trade cannot be resolved (no PLD in A's snapshot, and it is a
  // BUY so the liquidation path does not apply).
  assert.equal(out.transactions.filter((t) => t.reconciledFromDelta).length, 0);
  const u = out.unmapped.filter((x) => x.simplefinId === 'TX-buy-pld');
  assert.equal(u.length, 1);
  // Account B's holdings are entirely untouched by A's trade row -- no
  // transaction/unmapped item is produced for account B at all (it has no
  // trade rows of its own).
  assert.equal(out.transactions.filter((t) => t.ticker === 'PLD').length, 0);
});

await test('a trade whose simplefinId is already live is skipped entirely (no transaction, no unmapped)', () => {
  const liveTransactions = [
    { ticker: 'VNQ', side: 'buy', qty: 11, date: '2025-07-14', simplefinId: 'TX-buy-vnq' },
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'VNQ', shares: '11', purchase_price: '87.87', market_value: '966.55' }],
        transactions: [
          {
            id: 'TX-buy-vnq',
            posted: 1752451200,
            amount: '966.55',
            description: 'YOU BOUGHT VANGUARD REAL ESTATE ETF (VNQ) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(liveTransactions),
    liveTransactions,
  });
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 0);
});

await test('an approved sibling trade does not distort the delta split of the remaining one', () => {
  // TX-xlre-1 was approved last sync (24 shares), TX-xlre-2 is new. The
  // snapshot now has 48 shares and knownQty is 24, so only 24 remain to be
  // allocated -- all of them to the row still pending.
  const liveTransactions = [
    { ticker: 'XLRE', side: 'buy', qty: 24, date: '2025-07-14', simplefinId: 'TX-xlre-1' },
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'XLRE', shares: '48', purchase_price: '40.88', market_value: '1962.40' }],
        transactions: [
          { id: 'TX-xlre-1', posted: 1752451200, amount: '990.33', description: 'YOU BOUGHT SELECT SECTOR SPDR (XLRE) (Cash)' },
          { id: 'TX-xlre-2', posted: 1752624000, amount: '972.07', description: 'YOU BOUGHT SELECT SECTOR SPDR (XLRE) (Cash)' },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(liveTransactions),
    liveTransactions,
  });
  const rows = out.transactions.filter((t) => t.ticker === 'XLRE');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].simplefinId, 'TX-xlre-2');
  assert.equal(rows[0].qty, 24);
  assert.equal(rows[0].price, 972.07 / 24);
  assert.equal(out.unmapped.length, 0);
});

await test('an unresolvable trade row still goes to unmapped, carrying rawFields for diagnosis', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [],
        transactions: [
          {
            id: 'TX-buy-tflo',
            posted: 1752451200,
            amount: '959.98',
            description: 'YOU BOUGHT ISHARES TREASURY FLOATING RA (TFLO) (Cash)',
            payee: 'FIDELITY',
            pending: false,
            extra: { 'mystery-share-field': '19.05', nested: { ignored: true } },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 1);
  const u = out.unmapped[0];
  assert.ok(u.rawFields, 'unresolved trade rows must preserve the raw feed fields');
  assert.equal(u.rawFields['extra.mystery-share-field'], '19.05');
  assert.equal(u.rawFields.payee, 'FIDELITY');
  assert.equal(u.rawFields.pending, false);
  // Known/handled keys are never echoed back.
  assert.equal(u.rawFields.description, undefined);
  assert.equal(u.rawFields.amount, undefined);
  assert.equal(u.rawFields.id, undefined);
  // A nested object one level deep is captured as truncated JSON text, not
  // dropped (sep/2026).
  assert.equal(u.rawFields['extra.nested'], JSON.stringify({ ignored: true }));
});

await test('rawFields captures a nested extra object as truncated JSON text', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [],
        transactions: [
          {
            id: 'TX-buy-nested',
            posted: 1752451200,
            amount: '500.00',
            description: 'YOU BOUGHT SOME FUND (NESTED) (Cash)',
            extra: { trade: { shares: 3, price: 100 }, tags: ['a', 'b'] },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const u = out.unmapped[0];
  assert.equal(u.rawFields['extra.trade'], JSON.stringify({ shares: 3, price: 100 }));
  assert.equal(u.rawFields['extra.tags'], JSON.stringify(['a', 'b']));
});

await test('rawFields is capped at 30 keys and truncates long values to 200 chars', () => {
  const extra = { long: 'x'.repeat(500) };
  for (let i = 0; i < 40; i++) extra[`f${i}`] = i + 1;
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [],
        transactions: [
          {
            id: 'TX-buy-govt',
            posted: 1752451200,
            amount: '984.06',
            description: 'YOU BOUGHT ISHARES TR US TREAS BD ETF (GOVT) (Cash)',
            extra,
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const u = out.unmapped[0];
  assert.equal(Object.keys(u.rawFields).length, 30);
  assert.equal(u.rawFields['extra.long'].length, 200);
});

await test('feed-qty path: feedQtyField is set and rawFields is attached to the resolved candidate, not just unmapped rows', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        transactions: [
          {
            id: 'TX-buy-feedfield',
            posted: 1752451200,
            amount: '964.50',
            description: 'YOU BOUGHT SOME FUND (FEEDF) (Cash)',
            extra: { shares: 3, price: 321.5 },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const row = out.transactions.find((t) => t.ticker === 'FEEDF');
  assert.ok(row);
  assert.equal(row.qtyFromFeed, true);
  assert.equal(row.feedQtyField, 'shares');
  assert.equal(row.feedPriceField, 'price');
  assert.ok(row.rawFields, 'a resolved feed-qty candidate must still carry rawFields');
  assert.equal(row.rawFields['extra.shares'], 3);
  assert.equal(row.rawFields['extra.price'], 321.5);
});

await test('holdings-delta path: a resolved single-row candidate also carries rawFields when the feed sent extra fields', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'VNQ', shares: '11', purchase_price: '87.87', market_value: '966.55' }],
        transactions: [
          {
            id: 'TX-buy-vnq-raw',
            posted: 1752451200,
            amount: '966.55',
            description: 'YOU BOUGHT VANGUARD REAL ESTATE ETF (VNQ) (Cash)',
            payee: 'FIDELITY',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  const row = out.transactions.find((t) => t.ticker === 'VNQ');
  assert.ok(row);
  assert.equal(row.reconciledFromDelta, true);
  assert.ok(row.rawFields);
  assert.equal(row.rawFields.payee, 'FIDELITY');
});

await test('a new/changed stock position with no corroborating SimpleFin trade row never produces a sfstock-delta: candidate (removed, sep/2026)', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        // A brand-new AAPL position with no trade row at all -- pre-removal
        // this used to synthesize a `sfstock-delta:` estimate buy.
        holdings: [{ id: 'H1', symbol: 'AAPL', shares: '5', purchase_price: '150.00', market_value: '900.00' }],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  assert.equal(out.transactions.filter((t) => t.ticker === 'AAPL').length, 0);
  assert.equal(out.unmapped.filter((u) => u.description && u.description.includes('AAPL')).length, 0);
  const allIds = [...out.transactions, ...out.unmapped].map((x) => x.simplefinId).filter(Boolean);
  assert.ok(allIds.every((id) => !String(id).startsWith('sfstock-delta:')), 'no sfstock-delta: id anywhere in the output');
});

console.log('\n— "already recorded" coverage rule (sep/2026, closes the August VT case) —');

// Reproduces the reported bug: the user approved a VT buy back when this file
// still staged buy/sell candidates estimated purely from a holdings-snapshot
// share delta (simplefinId `sfstock-delta:...`, price = average cost, dated
// to the snapshot's own balance-date -- 2026-08-22 here). The next sync then
// saw the REAL SimpleFin "YOU BOUGHT ... (VT) (Cash)" rows for 08-21 and
// 09-22 (different ids, non-matching totals -- pruneSemanticallyMatchedTrades
// only matches id-less legacy rows, so neither could be recognized as
// already-live), and without this rule the ticker's one remaining snapshot
// delta would be split across both. The coverage rule instead drops the
// 08-21 row outright (already covered by the approved 08-22 estimate) and
// leaves only the 09-22 row to resolve, with the FULL delta.
await test('August VT case: the ambiguous 08-21 row goes to review, only 09-22 is staged with the full delta', () => {
  const live = [
    {
      ticker: 'VT',
      side: 'buy',
      qty: 100,
      price: 300,
      date: '2026-08-22',
      simplefinId: 'sfstock-delta:acct1:VT:100',
    },
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [{ id: 'H1', symbol: 'VT', shares: '103', purchase_price: '300.00', market_value: '30900.00' }],
        transactions: [
          {
            id: 'TX-vt-0821',
            posted: 1787270400, // 2026-08-21
            amount: '964.66',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
          {
            id: 'TX-vt-0922',
            posted: 1790035200, // 2026-09-22
            amount: '965.30',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  const vt = out.transactions.filter((t) => t.ticker === 'VT');
  assert.equal(vt.length, 1);
  assert.equal(vt[0].simplefinId, 'TX-vt-0922');
  assert.equal(vt[0].qty, 3);
  assert.equal(vt[0].price, 965.3 / 3);
  assert.equal(out.unmapped.filter((u) => u.simplefinId === 'TX-vt-0821').length, 1);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /saved trade has a different amount or date/);
});

await test('same case with a CSV/manual live row (no simplefinId) dated 08-21 -> 08-21 is held for review', () => {
  const live = [
    { ticker: 'VT', side: 'buy', qty: 100, price: 300, date: '2026-08-21' }, // no simplefinId: CSV/manual
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [{ id: 'H1', symbol: 'VT', shares: '103', purchase_price: '300.00', market_value: '30900.00' }],
        transactions: [
          {
            id: 'TX-vt-0821',
            posted: 1787270400, // 2026-08-21
            amount: '964.66',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
          {
            id: 'TX-vt-0922',
            posted: 1790035200, // 2026-09-22
            amount: '965.30',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  const vt = out.transactions.filter((t) => t.ticker === 'VT');
  assert.equal(vt.length, 1);
  assert.equal(vt[0].simplefinId, 'TX-vt-0922');
  assert.equal(vt[0].qty, 3);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /saved trade has a different amount or date/);
});

await test('two UNCOVERED same-ticker rows (no covering live record) both go to unmapped -- no split, no guess', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'VT', shares: '103', purchase_price: '300.00', market_value: '30900.00' }],
        transactions: [
          {
            id: 'TX-vt-0904',
            posted: 1788480000, // 2026-09-04
            amount: '964.66',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
          {
            id: 'TX-vt-0922',
            posted: 1790035200, // 2026-09-22
            amount: '965.30',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {} });
  assert.equal(out.transactions.filter((t) => t.ticker === 'VT').length, 0);
  const unmapped = out.unmapped.filter((u) => u.simplefinId === 'TX-vt-0904' || u.simplefinId === 'TX-vt-0922');
  assert.equal(unmapped.length, 2);
  for (const u of unmapped) assert.match(u.reason, /more than one trade for this ticker/);
});

await test('coverage rule never fires against a live row carrying a REAL SimpleFin id -- that case is id-only, handled by approvedSimplefinIds', () => {
  // A real (non-estimate, non-CSV) live simplefinId dated after this row must
  // NOT cover it via the date-based rule -- only an exact id match does, and
  // this live id does not match either trade row's id, so both remain
  // unresolved (single-row groups after grouping, since they're processed
  // independently -- here there's only one row so it goes to the holdings
  // delta path, but with a DIFFERENT ticker there's nothing to fall back to).
  const live = [{ ticker: 'VT', side: 'buy', qty: 100, price: 300, date: '2026-08-22', simplefinId: 'REAL-SF-ID-999' }];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [{ id: 'H1', symbol: 'VT', shares: '103', purchase_price: '300.00', market_value: '30900.00' }],
        transactions: [
          {
            id: 'TX-vt-0821',
            posted: 1787270400, // 2026-08-21
            amount: '964.66',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  // Not covered by the date rule (live id is real, not empty/estimate), so it
  // resolves via the normal single-row holdings-delta path instead.
  const vt = out.transactions.filter((t) => t.ticker === 'VT');
  assert.equal(vt.length, 1);
  assert.equal(vt[0].simplefinId, 'TX-vt-0821');
  assert.equal(vt[0].qty, 3); // 103 - 100
});

// ── side-match regression (auditor-caught before this ever shipped) ─────────
// isAlreadyCoveredByLiveRecord originally ignored `side`: a live SELL dated
// after an unrecorded real BUY of the same ticker would silently "cover" and
// drop the buy -- no transaction, no unmapped row, just gone. A sell proves
// nothing about whether an earlier buy was ever recorded.
await test('an unrelated manual SELL does not cover a never-recorded real BUY of the same ticker (side must match)', () => {
  const live = [
    { ticker: 'VOO', side: 'sell', qty: 2, price: 500, date: '2026-08-01' }, // no simplefinId: CSV/manual
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        // No VOO holding in this account's snapshot at all -> the buy can't
        // resolve via the holdings-delta path either, so it must surface as
        // unmapped, never be silently dropped.
        holdings: [],
        transactions: [
          {
            id: 'TX-voo-buy-0701',
            posted: Math.floor(Date.parse('2026-07-01T00:00:00Z') / 1000),
            amount: '1000.00',
            description: 'YOU BOUGHT VANGUARD S&P 500 ETF (VOO) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  // Must NOT be silently dropped: it lands in unmapped (or, with a matching
  // holdings snapshot, would resolve via the delta path) -- never nothing.
  assert.equal(out.transactions.filter((t) => t.ticker === 'VOO').length, 0);
  const u = out.unmapped.filter((x) => x.simplefinId === 'TX-voo-buy-0701');
  assert.equal(u.length, 1);
});

await test('same case but WITH a matching holdings snapshot: the buy resolves via the delta path instead of being silently dropped', () => {
  const live = [
    { ticker: 'VOO', side: 'sell', qty: 2, price: 500, date: '2026-08-01' }, // unrelated sell, no simplefinId
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [{ id: 'H1', symbol: 'VOO', shares: '3', purchase_price: '333.33', market_value: '1000.00' }],
        transactions: [
          {
            id: 'TX-voo-buy-0701',
            posted: Math.floor(Date.parse('2026-07-01T00:00:00Z') / 1000),
            amount: '1000.00',
            description: 'YOU BOUGHT VANGUARD S&P 500 ETF (VOO) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  const voo = out.transactions.filter((t) => t.ticker === 'VOO');
  assert.equal(voo.length, 1);
  assert.equal(voo[0].simplefinId, 'TX-voo-buy-0701');
  assert.equal(voo[0].side, 'buy');
  // knownQty from the live SELL is -2 (0 buys - 2 sells), snapshot has 3 ->
  // delta = 3 - (-2) = 5.
  assert.equal(voo[0].qty, 5);
  assert.equal(out.unmapped.filter((u) => u.simplefinId === 'TX-voo-buy-0701').length, 0);
});

await test('later legacy buy prevents speculative allocation and prompts review', () => {
  const live = [{ ticker: 'VT', side: 'buy', qty: 100, price: 300, date: '2026-08-22', simplefinId: 'sfstock-delta:acct1:VT:100' }];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [{ id: 'H1', symbol: 'VT', shares: '103', purchase_price: '300.00', market_value: '30900.00' }],
        transactions: [
          {
            id: 'TX-vt-0821',
            posted: 1787270400, // 2026-08-21
            amount: '964.66',
            description: 'YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (VT) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  assert.equal(out.transactions.filter((t) => t.ticker === 'VT').length, 0);
  assert.equal(out.unmapped.filter((u) => u.simplefinId === 'TX-vt-0821').length, 1);
  assert.match(out.unmapped[0].reason, /saved trade has a different amount or date/);
});

await test('legacy sell with different economics prompts review', () => {
  const live = [
    { ticker: 'DELL', side: 'sell', qty: 95, price: 130, date: '2026-08-15' }, // no simplefinId: CSV/manual, already covers the later SimpleFin sell row
  ];
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [], // fully liquidated
        transactions: [
          {
            id: 'TX-dell-sell-0810',
            posted: Math.floor(Date.parse('2026-08-10T00:00:00Z') / 1000),
            amount: '12119.75',
            description: 'YOU SOLD DELL TECHNOLOGIES INC CL C (DELL) (Cash)',
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: computeNetQty(live),
    liveTransactions: live,
  });
  // Covered: the live sell (08-15) is dated on/after the row (08-10), same
  // ticker, same side, no simplefinId -> silently skipped.
  assert.equal(out.transactions.filter((t) => t.ticker === 'DELL').length, 0);
  assert.equal(out.unmapped.filter((u) => u.simplefinId === 'TX-dell-sell-0810').length, 1);
  assert.match(out.unmapped[0].reason, /saved trade has a different amount or date/);
});

await test('Case B full liquidation is unaffected by the side check: an uncovered SELL with no matching holding still liquidates the full known position', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        id: 'acct1',
        holdings: [], // DELL absent from the snapshot entirely -- full liquidation path
        transactions: [
          {
            id: 'TX-sell-dell-full',
            posted: 1752451200,
            amount: '12119.75',
            description: 'YOU SOLD DELL TECHNOLOGIES INC CL C (DELL) (Cash)',
          },
        ],
      }),
    ],
  };
  // No liveTransactions at all -> nothing can cover this row; Case B (full
  // liquidation of the known position) still applies exactly as before.
  const out = mapSimplefinPayload(payload, { netQtyByTicker: { DELL: 95 } });
  const dell = out.transactions.filter((t) => t.ticker === 'DELL');
  assert.equal(dell.length, 1);
  assert.equal(dell[0].side, 'sell');
  assert.equal(dell[0].qty, 95);
  assert.equal(dell[0].reconciledFromDelta, true);
  assert.equal(out.unmapped.length, 0);
});

await test('backward compatible: without netQtyByTicker, trade rows keep going straight to unmapped', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [{ id: 'H1', symbol: 'VNQ', shares: '11', purchase_price: '87.87', market_value: '966.55' }],
        transactions: [
          {
            id: 'TX-buy-vnq',
            posted: 1752451200,
            amount: '966.55',
            description: 'YOU BOUGHT VANGUARD REAL ESTATE ETF (VNQ) (Cash)',
            extra: { shares: '11' },
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload);
  assert.equal(out.transactions.length, 0);
  assert.equal(out.unmapped.length, 1);
  assert.match(out.unmapped[0].reason, /qty\/price/);
});

console.log('\n— legacy trade semantic reconciliation —');

const tradeRow = (id, posted, amount, ticker = 'VT') => ({
  id,
  posted,
  amount: String(amount),
  description: `YOU BOUGHT VANGUARD TOTAL WORLD STOCK ETF (${ticker}) (Cash)`,
});

await test('legacy live trade on 08-21 is excluded before 09-22 delta allocation and consumes the raw delta candidate', () => {
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10, fee: 0 }];
  const out = mapSimplefinPayload({ accounts: [fidelityAccount({
    'balance-date': 1790035200,
    holdings: [{ symbol: 'VT', shares: '20', purchase_price: '10', market_value: '200' }],
    transactions: [tradeRow('old-feed-id', 1787270400, 100), tradeRow('new-feed-id', 1790035200, 100)],
  })] }, { netQtyByTicker: computeNetQty(live), liveTransactions: live });
  assert.equal(out.transactions.length, 1);
  assert.equal(out.transactions[0].simplefinId, 'new-feed-id');
  assert.equal(out.transactions[0].date, '2026-09-22');
  assert.equal(out.transactions[0].qty, 10);
  assert.equal(out.transactions[0].reconciledFromDelta, true);
});

await test('simplefinId remains the strongest approved-trade match', () => {
  const candidates = [{ simplefinId: 'same-id', date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 999 }];
  const live = [{ simplefinId: 'same-id', date: '2020-01-01', side: 'sell', ticker: 'OTHER', qty: 1, price: 1 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades(candidates, live), []);
});

await test('different simplefinIds prove distinct trades even when economics are identical', () => {
  const candidate = { simplefinId: 'feed-A', date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 100 };
  const live = [{ simplefinId: 'feed-B', date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([candidate], live), [candidate]);

  const out = mapSimplefinPayload({ accounts: [fidelityAccount({
    'balance-date': 1790035200,
    holdings: [{ symbol: 'VT', shares: '20', purchase_price: '10', market_value: '200' }],
    transactions: [tradeRow('feed-A', 1787270400, 100)],
  })] }, { netQtyByTicker: computeNetQty(live), liveTransactions: live });
  assert.equal(out.transactions.length, 1);
  assert.equal(out.transactions[0].simplefinId, 'feed-A');
});

await test('zero economic totals are never semantic matches', () => {
  const candidate = { date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 0 };
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 0, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([candidate], live), [candidate]);
});

await test('same ticker/side/date with a different economic value is preserved', () => {
  const candidate = { date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 101 };
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([candidate], live), [candidate]);
});

await test('semantic matching is a consumable multiset and chooses the closest cents', () => {
  const exact = { id: 'exact', date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 100 };
  const near = { id: 'near', date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 100.01 };
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([near, exact], live), [near]);
});

await test('an unscoped sale cannot cover fills in two Fidelity accounts', () => {
  const sale = { ticker:'AAA', date:'2026-08-21', qty:10, price:10, side:'sell' };
  const accounts = ['one','two'].map(id => fidelityAccount({id, holdings:[], transactions:
    [40,60].map(amount => ({id:'sale-'+amount,posted:1787270400,amount:String(amount),
      description:'YOU SOLD EXAMPLE (AAA) (Cash)'}))}));
  const run = t => mapSimplefinPayload({accounts}, {netQtyByTicker:computeNetQty([t]),liveTransactions:[t]});
  assert.equal(run(sale).unmapped.filter(row=>row.simplefinId).length,4);
  const scoped=run({...sale,accountId:'one'});
  assert.deepEqual(scoped.unmapped.filter(row=>row.simplefinId).map(row=>row.accountId),['two','two']);
  accounts[0].transactions.forEach(t=>{t.qty=1;});
  assert.equal(run({...sale,accountId:'one'}).transactions.filter(t=>t.accountId==='one').length,2);
});

await test('semantic totals accept canonical fee adjustment and one-cent rounding tolerance', () => {
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 3, price: 33.333, fee: 0.02 }];
  const adjusted = { date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 100.03 };
  assert.deepEqual(pruneSemanticallyMatchedTrades([adjusted], live), []);
});

await test('retroactive staged prune removes the old equivalent and keeps a new trade', () => {
  const old = { simplefinId: 'old-stage', date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 };
  const fresh = { simplefinId: 'new-stage', date: '2026-09-22', side: 'buy', ticker: 'VT', qty: 10, price: 10 };
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([old, fresh], live), [fresh]);
});

console.log('\n-- semantic matcher: settlement-date gap tolerance (sep/2026) --');

await test('legacy live row dated 08-20 vs SimpleFin candidate posted 08-21, same total -> pruned (1-day gap)', () => {
  const candidate = { date: '2026-08-21', side: 'buy', ticker: 'VT', economicAmount: 100 };
  const live = [{ date: '2026-08-20', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([candidate], live), []);
});

await test('a 5-day gap is outside the tolerance -> not pruned', () => {
  const candidate = { date: '2026-08-26', side: 'buy', ticker: 'VT', economicAmount: 100 };
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([candidate], live), [candidate]);
});

await test('a 3-day gap is exactly at the tolerance boundary -> pruned', () => {
  const candidate = { date: '2026-08-24', side: 'buy', ticker: 'VT', economicAmount: 100 };
  const live = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 }];
  assert.deepEqual(pruneSemanticallyMatchedTrades([candidate], live), []);
});

await test('same ticker, two distinct buys within the window with different totals -> only the matching one is pruned', () => {
  const candidateA = { id: 'cA', date: '2026-08-22', side: 'buy', ticker: 'VT', economicAmount: 100 };
  const candidateB = { id: 'cB', date: '2026-09-02', side: 'buy', ticker: 'VT', economicAmount: 250 };
  const live = [
    // Matches candidateA's total within the 3-day window.
    { date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 10, price: 10 },
    // A distinct, later recurring buy -- different total, more than 3 days
    // from candidateA and exact-matching only candidateB.
    { date: '2026-09-01', side: 'buy', ticker: 'VT', qty: 25, price: 10 },
  ];
  assert.deepEqual(
    pruneSemanticallyMatchedTrades([candidateA, candidateB], live),
    []
  );
});

console.log('\n-- mergeStagedTrades (sep/2026) --');

await test('stale multi-row split (08-21 + 09-22 same ticker) is replaced by a fresh single 09-22 row with full qty', () => {
  // Staged from an earlier sync: the 09-22 delta was proportionally split
  // across the still-pending 08-21 row and the 09-22 row (the real reported
  // bug). This sync recognizes the 08-21 row as already live (legacy
  // CSV/manual) and re-derives the 09-22 row with the FULL delta.
  const staged = [
    { id: 's1', simplefinId: 'old-feed-id', source: 'simplefin', date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 2.999, price: 321.66 },
    { id: 's2', simplefinId: 'new-feed-id', source: 'simplefin', date: '2026-09-22', side: 'buy', ticker: 'VT', qty: 3.001, price: 321.66 },
  ];
  const fresh = [
    { id: 'f1', simplefinId: 'new-feed-id', source: 'simplefin', date: '2026-09-22', side: 'buy', ticker: 'VT', qty: 6, price: 321.66 },
  ];
  const liveTx = [{ date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 2.999, price: 321.66, simplefinId: 'old-feed-id' }];
  const seenTradeSourceIds = new Set(['old-feed-id', 'new-feed-id']);
  const { transactions, added } = mergeStagedTrades(staged, fresh, { liveTx, seenTradeSourceIds });
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].simplefinId, 'new-feed-id');
  assert.equal(transactions[0].qty, 6);
  // Both ids were already staged before this call -- nothing NEW to review.
  assert.equal(added, 0);
});

await test('a staged row whose id is not in seenTradeSourceIds (outside this sync\'s window) is kept untouched', () => {
  const staged = [
    { id: 's1', simplefinId: 'old-outside-window', source: 'simplefin', date: '2026-05-01', side: 'buy', ticker: 'BND', qty: 5, price: 80 },
  ];
  const { transactions, added } = mergeStagedTrades(staged, [], { liveTx: [], seenTradeSourceIds: new Set() });
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].simplefinId, 'old-outside-window');
  assert.equal(added, 0);
});

await test('added counts only genuinely new fresh rows, not corrections of already-staged ids', () => {
  const staged = [
    { id: 's1', simplefinId: 'existing-id', source: 'simplefin', date: '2026-08-01', side: 'buy', ticker: 'AAPL', qty: 1, price: 100 },
  ];
  const fresh = [
    // Correction of the already-staged row (qty changed) -- not "new".
    { id: 'f1', simplefinId: 'existing-id', source: 'simplefin', date: '2026-08-01', side: 'buy', ticker: 'AAPL', qty: 2, price: 100 },
    // A genuinely new trade.
    { id: 'f2', simplefinId: 'brand-new-id', source: 'simplefin', date: '2026-08-05', side: 'buy', ticker: 'MSFT', qty: 1, price: 300 },
  ];
  const seenTradeSourceIds = new Set(['existing-id', 'brand-new-id']);
  const { transactions, added } = mergeStagedTrades(staged, fresh, { liveTx: [], seenTradeSourceIds });
  assert.equal(transactions.length, 2);
  assert.equal(added, 1);
});

await test('live-by-simplefinId dedupe still applies to fresh rows', () => {
  const liveTx = [{ ticker: 'MSFT', side: 'buy', qty: 1, date: '2026-08-05', simplefinId: 'already-live' }];
  const fresh = [{ id: 'f1', simplefinId: 'already-live', source: 'simplefin', date: '2026-08-05', side: 'buy', ticker: 'MSFT', qty: 1, price: 300 }];
  const { transactions, added } = mergeStagedTrades([], fresh, { liveTx, seenTradeSourceIds: new Set(['already-live']) });
  assert.equal(transactions.length, 0);
  assert.equal(added, 0);
});

await test('live-by-dupKey dedupe applies to equal prices and no stable IDs', () => {
  const liveTx = [{ ticker: 'MSFT', side: 'buy', qty: 1, price: 300, date: '2026-08-05' }];
  const fresh = [{ id: 'f1', source: 'simplefin', date: '2026-08-05', side: 'buy', ticker: 'MSFT', qty: 1, price: 300 }];
  assert.equal(tradeDupKey(fresh[0]), tradeDupKey(liveTx[0]));
  const { transactions, added } = mergeStagedTrades([], fresh, { liveTx, seenTradeSourceIds: new Set() });
  assert.equal(transactions.length, 0);
  assert.equal(added, 0);
});

await test('synthetic sfbond-buy:/sfstock-delta: staged ids are always dropped and replaced, even if absent from seenTradeSourceIds', () => {
  const staged = [
    { id: 's1', simplefinId: 'sfbond-buy:SOME BOND|4.85|2032-09-24', source: 'simplefin', date: '2026-09-01', side: 'buy', ticker: '20320924485', qty: 0.5, price: 1000 },
  ];
  const fresh = [
    { id: 'f1', simplefinId: 'sfbond-buy:SOME BOND|4.85|2032-09-24', source: 'simplefin', date: '2026-09-22', side: 'buy', ticker: '20320924485', qty: 1, price: 1000 },
  ];
  const { transactions, added } = mergeStagedTrades(staged, fresh, { liveTx: [], seenTradeSourceIds: new Set() });
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].qty, 1);
  assert.equal(added, 0);
});

await test('a leftover sfstock-delta: staged row (from before that estimate path was removed) is dropped on the next sync, and a stale 08-21 staged trade whose id is in seenTradeSourceIds is dropped too', () => {
  const staged = [
    // Leftover from before sfstock-delta: candidates were removed -- must be
    // dropped unconditionally, even though `fresh` produces nothing for it.
    { id: 's1', simplefinId: 'sfstock-delta:acct1:VT:100', source: 'simplefin', date: '2026-08-22', side: 'buy', ticker: 'VT', qty: 100, price: 300 },
    // Stale sibling of a real trade this sync re-derives -- its id was seen
    // in this sync's window (seenTradeSourceIds), so it is dropped and
    // replaced by whatever `fresh` produced (nothing, here -- it is now
    // covered by the approved 08-22 estimate and correctly omitted).
    { id: 's2', simplefinId: 'TX-vt-0821', source: 'simplefin', date: '2026-08-21', side: 'buy', ticker: 'VT', qty: 3, price: 321.55 },
  ];
  const fresh = [
    { id: 'f1', simplefinId: 'TX-vt-0922', source: 'simplefin', date: '2026-09-22', side: 'buy', ticker: 'VT', qty: 3, price: 321.77 },
  ];
  const seenTradeSourceIds = new Set(['TX-vt-0821', 'TX-vt-0922']);
  const { transactions, added } = mergeStagedTrades(staged, fresh, { liveTx: [], seenTradeSourceIds });
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].simplefinId, 'TX-vt-0922');
  assert.equal(added, 1);
});

console.log('\n-- bond/CD trade rows link to the synthesized bond buy (sep/2026) --');

const VERSABANK_HOLDING_DESC = 'VERSABANK USA NATL ASSN HOLDIG CD 4.85000% 09/24/2032';
const VERSABANK_TRADE_DESC =
  'YOU BOUGHT FACT SHEET TO FOLLOW VERSABANK USA NATL ASSN HOLDIG CD 4.85000% 09/24/2032 (Cash)';

await test('bond/CD trade with a matching holding: no unmapped row, one bond buy with the synthetic ticker/date/qty/price', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        'balance-date': 1790208000, // account snapshot date (09-24) -- must NOT be used for the buy's date
        holdings: [
          {
            id: 'H-versabank',
            symbol: '',
            description: VERSABANK_HOLDING_DESC,
            purchase_price: '1000.00',
            shares: '1',
          },
        ],
        transactions: [
          {
            id: 'TX-versabank-buy',
            posted: 1790035200, // 2026-09-22
            amount: '-1000.00',
            description: VERSABANK_TRADE_DESC,
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {}, liveTransactions: [] });
  const unmappedForThis = out.unmapped.filter((u) => u.simplefinId === 'TX-versabank-buy');
  assert.equal(unmappedForThis.length, 0, 'no unmapped row should be raised for this bond purchase');
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 1);
  const b = buys[0];
  assert.equal(b.ticker, '20320924485');
  assert.equal(b.date, '2026-09-22');
  assert.equal(b.qty, 1);
  assert.equal(b.price, 1000);
});

await test('bond/CD trade with NO matching holding: unmapped with the new bond/CD reason', () => {
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [], // no matching holding in this account's snapshot
        transactions: [
          {
            id: 'TX-versabank-buy-2',
            posted: 1790035200,
            amount: '-1000.00',
            description: VERSABANK_TRADE_DESC,
          },
        ],
      }),
    ],
  };
  const out = mapSimplefinPayload(payload, { netQtyByTicker: {}, liveTransactions: [] });
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 0);
  const unmappedForThis = out.unmapped.filter((u) => u.simplefinId === 'TX-versabank-buy-2');
  assert.equal(unmappedForThis.length, 1);
  assert.match(unmappedForThis[0].reason, /bond\/CD purchase recognized/);
  assert.match(unmappedForThis[0].reason, /4\.85/);
  assert.match(unmappedForThis[0].reason, /2032-09-24/);
});

await test('bond/CD trade already known in live transactions: no unmapped, no bond buy (snapshot suppressed the synthesized row)', () => {
  const knownDescKey = `${'VERSABANK USA NATL ASSN HOLDIG CD'}|4.85|2032-09-24`;
  const payload = {
    accounts: [
      fidelityAccount({
        holdings: [
          {
            id: 'H-versabank',
            symbol: '',
            description: VERSABANK_HOLDING_DESC,
            purchase_price: '1000.00',
            shares: '1',
          },
        ],
        transactions: [
          {
            id: 'TX-versabank-buy-3',
            posted: 1790035200,
            amount: '-1000.00',
            description: VERSABANK_TRADE_DESC,
          },
        ],
      }),
    ],
  };
  const liveTransactions = [
    {
      ticker: 'CUSIP-ALREADY-KNOWN',
      side: 'buy',
      assetClass: 'Bank Bonds',
      qty: 1,
      price: 1000,
      date: '2025-01-01',
      couponRate: 4.85,
      maturityDate: '2032-09-24',
    },
  ];
  const knownBondsByDescKey = new Map([[knownDescKey, 'CUSIP-ALREADY-KNOWN']]);
  const out = mapSimplefinPayload(payload, {
    netQtyByTicker: {},
    liveTransactions,
    knownBondsByDescKey,
  });
  const buys = out.transactions.filter((t) => t.assetClass === 'Bank Bonds' && t.side === 'buy');
  assert.equal(buys.length, 0, 'the bond is already known -- bondBuyTransactions must not re-synthesize it');
  const unmappedForThis = out.unmapped.filter((u) => u.simplefinId === 'TX-versabank-buy-3');
  assert.equal(unmappedForThis.length, 0, 'a known bond must not be surfaced as unresolved either');
});

console.log(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);

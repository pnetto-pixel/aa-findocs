// Public dividend facts that the automatic sources do not return. They only fill
// what a source leaves out; per-share amounts are needed only for delisted tickers.
//
// STOR: company releases (Q3 2021: SEC 8-K EX-99.1 of 2021-09-13). Delisted in
//       Feb 2023, so Yahoo no longer knows the symbol.
// URNM: Fidelity posted the 2021 distribution on 2022-01-03 (announced pay date
//       2021-12-31, a holiday weekend), so it counts in 2022 like the statement.
// PROSY: stockanalysis.com dividend history.
export const KNOWN_PAYMENTS = {
  PROSY: [
    { exDate: '2022-09-01', payDate: '2022-10-13' },
    { exDate: '2023-11-02', payDate: '2023-12-13' },
  ],
  STOR: [
    { exDate: '2021-06-29', payDate: '2021-07-15', amount: 0.36 },
    { exDate: '2021-09-29', payDate: '2021-10-15', amount: 0.385 },
    { exDate: '2021-12-30', payDate: '2022-01-18', amount: 0.385 },
    { exDate: '2022-03-30', payDate: '2022-04-15', amount: 0.385 },
    { exDate: '2022-06-29', payDate: '2022-07-15', amount: 0.385 },
    { exDate: '2022-09-29', payDate: '2022-10-17', amount: 0.41 },
  ],
  URNM: [
    { exDate: '2021-12-28', payDate: '2022-01-03' },
  ],
};

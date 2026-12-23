import type { DateStr } from '../domain/dates';

/**
 * Used for a currency until its first daily rate is stored. Market rates from
 * the npm package @fawazahmed0/currency-api, rounded to 6 digits.
 */
export const FALLBACK_RATES: { date: DateStr; perInr: Readonly<Record<string, number>> } = {
  date: '2026-12-23',
  /** Units of the currency per 1 INR. */
  perInr: {
    AUD: 0.0165943,
    BRL: 0.0609461,
    CAD: 0.0154662,
    CHF: 0.00932382,
    CNY: 0.0722299,
    CZK: 0.246549,
    DKK: 0.0753595,
    EUR: 0.0100809,
    GBP: 0.0084366,
    HKD: 0.0843962,
    HUF: 3.7073,
    IDR: 198.508,
    ILS: 0.0359203,
    INR: 1,
    ISK: 1.37108,
    JPY: 1.74114,
    KRW: 14.4188,
    MXN: 0.215156,
    MYR: 0.0449795,
    NOK: 0.107211,
    NZD: 0.0200744,
    PHP: 0.69199,
    PLN: 0.0447817,
    RON: 0.0539207,
    SEK: 0.113518,
    SGD: 0.0140204,
    THB: 0.367772,
    TRY: 0.554513,
    USD: 0.0107689,
    ZAR: 0.192387,
  },
};

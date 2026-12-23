/** EUR plus the currencies in the European Central Bank's daily reference rates. */
export const CURRENCIES: readonly string[] = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD',
  'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK',
  'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
];

// ISO 4217. Fixed here because Intl's display digits differ between runtimes.
const NO_DECIMALS = new Set(['ISK', 'JPY', 'KRW']);

/** The largest amount that can be entered, in minor units. */
export const MAX_AMOUNT = 1_000_000_000_000;

export function minorDigits(currency: string): number {
  return NO_DECIMALS.has(currency) ? 0 : 2;
}

/**
 * The only place where amounts are converted and rounded; halves go up. `rate`
 * is units of `to` per 1 unit of `from`.
 */
export function convertMinor(minor: number, from: string, to: string, rate: number): number {
  const exact = (minor * rate * 10 ** minorDigits(to)) / 10 ** minorDigits(from);
  // Floating point can leave a half slightly too small: 50 x 0.29 gives 14.499999999999998.
  return Math.round(exact * (1 + 8 * Number.EPSILON));
}

/** `inrRate` is units of `currency` per 1 INR. */
export function inrToMinor(inr: number, currency: string, inrRate: number): number {
  return convertMinor(inr * 10 ** minorDigits('INR'), 'INR', currency, inrRate);
}

/** Whole parts that add up to `total`; leftover units go to the first parts. */
export function splitEvenly(total: number, parts: number): number[] {
  const share = Math.floor(total / parts);
  const leftover = total - share * parts;
  return Array.from({ length: parts }, (_, i) => (i < leftover ? share + 1 : share));
}

import type { DateStr } from '@/lib/domain/dates';
import { CURRENCIES, MAX_AMOUNT, minorDigits } from '@/lib/domain/money';

// Until there are translations, everything is written the same way for everyone.
const LOCALE = 'en-US';

/** An amount in whole minor units, such as `₹37,800` or `$12.50`. */
export function formatMoney(minor: number, currency: string): string {
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    trailingZeroDisplay: 'stripIfInteger',
  }).format(minor / 10 ** digits);
}

/** For the axis of a chart whose highest amount is `most`: short, such as `€1.2K`, once that is long. */
export function formatAxisMoney(minor: number, currency: string, most: number): string {
  const unit = 10 ** minorDigits(currency);
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: most / unit >= 10_000 ? 'compact' : 'standard',
    minimumFractionDigits: 0,
    maximumFractionDigits: most / unit < 10 ? minorDigits(currency) : 1,
  }).format(minor / unit);
}

/** An amount as someone would type it, which `parseMoneyInput` reads back. */
export function moneyInput(minor: number, currency: string): string {
  const digits = minorDigits(currency);
  return (minor / 10 ** digits).toFixed(minor % 10 ** digits === 0 ? 0 : digits);
}

/** Such as `45 min`, `2 hr` or `1 hr 30 min`. */
export function formatDuration(minutes: number): string {
  const unit = (value: number, name: 'hour' | 'minute') =>
    new Intl.NumberFormat(LOCALE, { style: 'unit', unit: name, unitDisplay: 'short' }).format(value);
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours > 0 && unit(hours, 'hour'), rest > 0 && unit(rest, 'minute')].filter(Boolean).join(' ');
}

const currencyNames = new Intl.DisplayNames(LOCALE, { type: 'currency' });
/** For a choice of currency, such as `EUR – Euro`. */
export const CURRENCY_OPTIONS = CURRENCIES.map((code) => ({ value: code, label: `${code} – ${currencyNames.of(code)}` }));

/** The catalogue's costs, which are whole rupees. */
export const formatRupees = (inr: number): string => formatMoney(inr * 10 ** minorDigits('INR'), 'INR');

/**
 * A typed amount in whole minor units, or null when it is not clearly one. Both
 * `1,200.50` and `1.200,50` are read; `1.200` could mean either, so it is not.
 */
export function parseMoneyInput(text: string, currency: string): number | null {
  const number = withoutCurrency(text.normalize('NFKC'), currency).replace(/[\s'’]/g, '');
  const digits = minorDigits(currency);
  // Commas after every third digit, or as in India: 1,20,000.
  const commas = '\\d{1,3}(?:,\\d{2,3})*,\\d{3}';
  const dots = '\\d{1,3}(?:\\.\\d{3})+';
  const part = `(\\d{1,${digits}})`;
  const forms = ['(\\d+)', `(${commas})`];
  if (digits > 0) forms.push(`(\\d*)[.,]${part}`, `(${commas})\\.${part}`, `(${dots}),${part}`);
  const match = forms.map((form) => new RegExp(`^${form}$`).exec(number)).find((found) => found !== null);
  if (!match) return null;
  const [, whole, decimals = ''] = match;
  const minor = Number(whole.replace(/\D/g, '') + decimals.padEnd(digits, '0'));
  return minor <= MAX_AMOUNT ? minor : null;
}

/** Removes the currency's own code or sign from either end. */
function withoutCurrency(text: string, currency: string): string {
  const signs = (['symbol', 'narrowSymbol', 'code'] as const).map(
    (currencyDisplay) =>
      new Intl.NumberFormat(LOCALE, { style: 'currency', currency, currencyDisplay })
        .formatToParts(0)
        .find(({ type }) => type === 'currency')!.value,
  );
  const trimmed = text.trim();
  for (const sign of signs) {
    if (trimmed.toUpperCase().startsWith(sign.toUpperCase())) return trimmed.slice(sign.length);
    if (trimmed.toUpperCase().endsWith(sign.toUpperCase())) return trimmed.slice(0, -sign.length);
  }
  return trimmed;
}

const DATE_STYLES = {
  /** `Mar 1, 2027` */
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  /** `Mon, Mar 1` */
  day: { weekday: 'short', day: 'numeric', month: 'short' },
  /** `Mar 1` */
  short: { day: 'numeric', month: 'short' },
  /** `Mar` */
  month: { month: 'short' },
  /** `Mon` */
  weekday: { weekday: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/** The date is the same for every viewer, whatever their time zone. */
export function formatDate(date: DateStr, style: keyof typeof DATE_STYLES): string {
  return new Intl.DateTimeFormat(LOCALE, { ...DATE_STYLES[style], timeZone: 'UTC' }).format(new Date(`${date}T00:00Z`));
}

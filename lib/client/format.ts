import type { DateStr } from '@/lib/domain/dates';
import { minorDigits } from '@/lib/domain/money';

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

const DATE_STYLES = {
  /** `Mar 1, 2027` */
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  /** `Mon, Mar 1` */
  day: { weekday: 'short', day: 'numeric', month: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/** The date is the same for every viewer, whatever their time zone. */
export function formatDate(date: DateStr, style: keyof typeof DATE_STYLES): string {
  return new Intl.DateTimeFormat(LOCALE, { ...DATE_STYLES[style], timeZone: 'UTC' }).format(new Date(`${date}T00:00Z`));
}

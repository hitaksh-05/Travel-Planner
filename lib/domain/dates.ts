/** A calendar date as `YYYY-MM-DD`. It has no time zone. */
export type DateStr = string;

const DAY_MS = 86_400_000;

function toUtc(d: DateStr): number {
  const [year, month, day] = d.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function fromUtc(ms: number): DateStr {
  return new Date(ms).toISOString().slice(0, 10);
}

/** True only for dates that exist, so `2027-02-29` is refused. */
export function isDateStr(v: unknown): v is DateStr {
  // Impossible dates roll over in Date.UTC, so they do not survive the round trip.
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && fromUtc(toUtc(v)) === v;
}

export function addDays(d: DateStr, n: number): DateStr {
  return fromUtc(toUtc(d) + n * DAY_MS);
}

/** Negative when `end` is before `start`. */
export function nightsBetween(start: DateStr, end: DateStr): number {
  return (toUtc(end) - toUtc(start)) / DAY_MS;
}

/** The date on the viewer's own calendar; the machine's time zone if none is given. */
export function todayLocal(now: Date = new Date(), timeZone?: string): DateStr {
  const parts = new Intl.DateTimeFormat('en-US', {
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

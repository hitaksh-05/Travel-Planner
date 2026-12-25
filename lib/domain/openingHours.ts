import { addDays, type DateStr } from './dates';

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MIN = 24 * 60;

interface Rule {
  /** From 0 for January and for Sunday. Null means all. */
  months: number[] | null;
  days: number[] | null;
  /** In minutes of the day. The end is above a day's length if it is after midnight. Empty means closed. */
  spans: [from: number, to: number][];
}
export type OpeningHours = Rule[];

const list = (names: string[]) => `(?:${names.join('|')})(?:[-,](?:${names.join('|')}))*`;
const TIME = '(?:[01]\\d|2[0-4]):[0-5]\\d';
const RULE = new RegExp(
  `^(?:(${list(MONTHS)}):? ?)?(?:(${list([...DAYS, 'PH'])}):? )?(24/7|off|closed|${TIME}-${TIME}(?:, ?${TIME}-${TIME})*)$`,
);

/**
 * Reads the common part of how OpenStreetMap writes opening hours. Null for
 * anything else, because a wrong guess would send people away from open doors.
 * What is said about public holidays is left out, so do not use it for those.
 */
export function parseOpeningHours(text: string): OpeningHours | null {
  const rules: Rule[] = [];
  for (const part of text.split(';').map((each) => each.trim()).filter(Boolean)) {
    const match = RULE.exec(part);
    if (!match) return null;
    const [, months, days, times] = match;
    if (days === 'PH') continue;
    const rule = { months: expand(months, MONTHS), days: expand(days, DAYS), spans: spansOf(times) };
    if (rule.months === undefined || rule.days === undefined || rule.spans === undefined) return null;
    rules.push(rule as Rule);
  }
  return rules.length > 0 ? rules : null;
}

/** `Sa-Mo,We` as numbers. Undefined if it makes no sense. */
function expand(text: string | undefined, names: string[]): number[] | null | undefined {
  if (text === undefined) return null;
  const numbers: number[] = [];
  for (const part of text.split(',').filter((each) => each !== 'PH')) {
    const ends = part.split('-').map((name) => names.indexOf(name));
    if (ends.length > 2 || ends.includes(-1)) return undefined;
    const [from, to = from] = ends;
    for (let i = from; ; i = (i + 1) % names.length) {
      numbers.push(i);
      if (i === to) break;
    }
  }
  return numbers;
}

function spansOf(times: string): Rule['spans'] | undefined {
  if (times === '24/7') return [[0, DAY_MIN]];
  if (times === 'off' || times === 'closed') return [];
  const spans = times.split(',').map((span) => span.trim().split('-').map(minuteOfDay) as [number, number]);
  if (spans.some(([from, to]) => from >= DAY_MIN || to > DAY_MIN)) return undefined;
  return spans.map(([from, to]) => [from, to > from ? to : to + DAY_MIN]);
}

/** `HH:MM` in minutes. */
export function minuteOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Whether a place is open on a day, at a time if there is one, and until the end if that is known. */
export function openAt(
  hours: OpeningHours,
  date: DateStr,
  startTime: string | null,
  durationMin: number | null,
): 'open' | 'closed' | 'closesEarly' {
  const today = spansOn(hours, date);
  if (startTime === null) return today.length > 0 ? 'open' : 'closed';
  const start = minuteOfDay(startTime);
  const sinceYesterday = spansOn(hours, addDays(date, -1)).map(([from, to]) => [from - DAY_MIN, to - DAY_MIN]);
  const span = joined([...today, ...sinceYesterday]).find(([from, to]) => from <= start && start < to);
  if (!span) return 'closed';
  // Until midnight can also mean that it goes on after it.
  return durationMin !== null && start + durationMin > span[1] && span[1] !== DAY_MIN ? 'closesEarly' : 'open';
}

/** Makes one of those that touch or overlap. */
function joined(spans: number[][]): number[][] {
  const result: number[][] = [];
  for (const [from, to] of spans.toSorted((a, b) => a[0] - b[0])) {
    const last = result.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else result.push([from, to]);
  }
  return result;
}

function spansOn(hours: OpeningHours, date: DateStr): Rule['spans'] {
  const day = new Date(`${date}T00:00Z`);
  const rule = hours.findLast(
    ({ months, days }) =>
      (months === null || months.includes(day.getUTCMonth())) && (days === null || days.includes(day.getUTCDay())),
  );
  return rule?.spans ?? [];
}

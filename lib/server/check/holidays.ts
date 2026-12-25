import Holidays from 'date-holidays';
import type { Holiday } from '@/lib/domain/check';
import { addDays, type DateStr } from '@/lib/domain/dates';

/**
 * Public holidays of a whole country, from a list that comes with the app. Null
 * if the country is not in it. Those of single states or regions are left out.
 * For the server only: the list is several megabytes.
 */
export function publicHolidays(countryCode: string, from: DateStr, to: DateStr): Holiday[] | null {
  const calendar = new Holidays(countryCode, { languages: ['en'], types: ['public'] });
  if (!calendar.getCountries()[countryCode]) return null;
  const found: Holiday[] = [];
  // One that starts in December can go on in January.
  for (let year = Number(from.slice(0, 4)) - 1; year <= Number(to.slice(0, 4)); year++) {
    for (const { date, start, end, name } of calendar.getHolidays(year)) {
      const first = date.slice(0, 10);
      for (let day = 0; day < daysOf(date, (end.getTime() - start.getTime()) / 3_600_000); day++) {
        const on = addDays(first, day);
        if (on >= from && on <= to && !found.some((other) => other.date === on)) found.push({ date: on, name });
      }
    }
  }
  return found.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Countries for which the list leaves out nationwide holidays, seen in December 2026. Look
 * again when the package is updated. The names are examples of what is missing.
 */
const INCOMPLETE = new Set([
  'IN', // Holi, Diwali, Eid
  'TH', // Makha Bucha, Visakha Bucha, Asanha Bucha
  'FJ', // Diwali
  'GY', // Phagwah, Diwali
  'PH', // All Saints' Day and other special days, which it does not count as public
]);

/** Whether `publicHolidays` is known to miss some in a country. */
export const lacksHolidays = (countryCode: string): boolean => INCOMPLETE.has(countryCode);

/**
 * How many days it touches. `date` is such as `2027-05-16 00:00:00 -0600`, where the
 * end says that it starts six hours before: on the evening before, which is not counted.
 */
function daysOf(date: string, hours: number): number {
  const [, startHour, early = '0'] = /^\S+ (\d\d):\S+(?: -(\d\d)\d\d)?$/.exec(date) ?? ['', '0'];
  // A day on which the clocks change has 23 or 25 hours.
  return Math.max(1, Math.round((Number(startHour) - Number(early) + hours) / 24 + 0.4));
}

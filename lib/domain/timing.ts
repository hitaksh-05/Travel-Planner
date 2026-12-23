import { addDays, type DateStr } from './dates';

interface Dates {
  startDate: DateStr;
  endDate: DateStr;
}

export type Timing = 'upcoming' | 'ongoing' | 'past';

/** `today` is the date on the traveller's own calendar. A trip that ends today is not past yet. */
export function timingOf({ startDate, endDate }: Dates, today: DateStr): Timing {
  if (endDate < today) return 'past';
  return startDate > today ? 'upcoming' : 'ongoing';
}

/** Current and coming trips, soonest first, then past ones, latest first. */
export function byRelevance<T extends Dates>(trips: T[], today: DateStr): T[] {
  const { past = [], ahead = [] } = Object.groupBy(trips, (trip) => (timingOf(trip, today) === 'past' ? 'past' : 'ahead'));
  return [
    ...ahead.sort((a, b) => a.startDate.localeCompare(b.startDate)),
    ...past.sort((a, b) => b.startDate.localeCompare(a.startDate)),
  ];
}

/** What a new trip starts with: 30 days ahead, for 7 nights. */
export function startingDates(today: DateStr): Dates {
  const startDate = addDays(today, 30);
  return { startDate, endDate: addDays(startDate, 7) };
}

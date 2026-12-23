import { useTranslations } from 'next-intl';
import { formatDate } from '@/lib/client/format';
import { addDays, nightsBetween } from '@/lib/domain/dates';
import type { StopView, TripView } from '@/lib/domain/types';

/** The days of a stop, from arrival to departure, as days after arriving. */
export const daysOf = ({ nights }: StopView): number[] => Array.from({ length: nights + 1 }, (_, day) => day);

/** Puts a day of a stop into words, numbered from the start of the trip: `Day 5 · Fri, Mar 5`. */
export function useDayName(trip: TripView): (stop: StopView, dayOffset: number | null) => string {
  const t = useTranslations('trip.days');
  return (stop, dayOffset) => {
    if (dayOffset === null) return t('notScheduled');
    const date = addDays(stop.arrival, dayOffset);
    return t('day', { number: nightsBetween(trip.startDate, date) + 1, date: formatDate(date, 'day') });
  };
}

/** For a `<select>`: every day of the stop, and "Not scheduled" at the end. */
export function useDayOptions(trip: TripView): (stop: StopView) => { value: string; label: string }[] {
  const dayName = useDayName(trip);
  return (stop) => [...daysOf(stop), null].map((day) => ({ value: dayValue(day), label: dayName(stop, day) }));
}

const NO_DAY = 'none';
export const dayValue = (dayOffset: number | null): string => (dayOffset === null ? NO_DAY : String(dayOffset));

/** The day a value stands for. The first one if the stop has no such day, for instance in an old address. */
export function readDay(stop: StopView, value: string): number | null {
  return value === NO_DAY ? null : (daysOf(stop).find((day) => String(day) === value) ?? 0);
}

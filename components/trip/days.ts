import { useTranslations } from 'next-intl';
import { useFormats } from '@/lib/client/useFormats';
import { ofDay } from '@/lib/client/tripEdits';
import { addDays, nightsBetween, type DateStr } from '@/lib/domain/dates';
import { tripDays } from '@/lib/domain/itinerary';
import type { PlannedActivity, StopView, TripView } from '@/lib/domain/types';

/** The days of a stop, from arrival to departure, as days after arriving. */
export const daysOf = ({ nights }: StopView): number[] => Array.from({ length: nights + 1 }, (_, day) => day);

export interface TripDay {
  date: DateStr;
  /** The cities of that day: two on a travel day, none on one that is still to plan. */
  places: { stop: StopView; dayOffset: number; activities: PlannedActivity[] }[];
}

/** Every day of the trip with what is planned, for the views that go by date. */
export function datesOf({ startDate, endDate, stops }: TripView): TripDay[] {
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  return tripDays(startDate, endDate, stops).map(({ date, stops: here }) => ({
    date,
    places: here.map(({ id, dayOffset }) => {
      const stop = byId.get(id)!;
      return { stop, dayOffset, activities: ofDay(stop, dayOffset) };
    }),
  }));
}

/** Puts a day of a stop into words, numbered from the start of the trip: `Day 5 · Fri, Mar 5`. */
export function useDayName(trip: TripView): (stop: StopView, dayOffset: number | null) => string {
  const t = useTranslations('trip.days');
  const dateName = useDateName(trip);
  return (stop, dayOffset) => (dayOffset === null ? t('notScheduled') : dateName(addDays(stop.arrival, dayOffset)));
}

/** The same for a date. */
export function useDateName({ startDate }: TripView): (date: DateStr) => string {
  const { formatDate } = useFormats();
  const t = useTranslations('trip.days');
  return (date) => t('day', { number: nightsBetween(startDate, date) + 1, date: formatDate(date, 'day') });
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

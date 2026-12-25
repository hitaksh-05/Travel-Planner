import type { PlannedActivity, StopView, TripView } from '@/lib/domain/types';
import { legsBetween } from '@/lib/domain/travel';
import { addDays } from '@/lib/domain/dates';

export const testActivity = (id: string, name: string, more: Partial<PlannedActivity> = {}): PlannedActivity => ({
  id, name, activityKey: null, category: 'other', imageUrl: null, dayOffset: 0, startTime: null, durationMin: null,
  costMinor: 0, costBasis: 'person', note: '', position: 0, lat: null, lng: null, source: null, ...more,
});

/** Stops as `[key, name, nights, activities]`, from the first day of the trip on. */
type StopParts = [key: string, name: string, nights: number, activities?: PlannedActivity[]];

/** A trip from March 1, 2027 in euros, for 9 nights unless `more` says otherwise. */
export function testTrip(parts: StopParts[], more: Partial<TripView> = {}): TripView {
  const startDate = more.startDate ?? '2027-03-01';
  const endDate = more.endDate ?? addDays(startDate, 9);
  let arrival = startDate;
  const stops = parts.map(([key, name, nights, activities = []]): StopView => {
    const stop = {
      id: `s-${key}`, nights, arrival, departure: addDays(arrival, nights), activities,
      city: { key, name, countryName: 'Italy', countryCode: 'IT', admin: '', lat: 0, lng: 0, imageUrl: null, imageCredit: null },
    };
    arrival = stop.departure;
    return stop;
  });
  const planned = parts.reduce((sum, [, , nights]) => sum + nights, 0);
  const none = { totalMinor: 0, estimateMinor: 0 };
  return {
    id: 't1', title: 'Spring', note: '', coverUrl: null, startDate, endDate, travellers: 2, currency: 'EUR',
    targetMinor: null, estimateAccommodation: true, estimateFood: true, isPublic: false, shareKey: null, version: 1,
    role: 'owner', memberCount: 1, stops, legs: legsBetween(stops, []), expenses: [], unplannedNights: 9 - planned,
    budget: {
      totalMinor: 120_000, averageDailyMinor: 12_000, remainingMinor: null, unscheduledMinor: 0, unpricedActivities: 0, days: [],
      categories: { transport: none, accommodation: none, activities: none, food: none, misc: none },
    },
    ...more,
  };
}

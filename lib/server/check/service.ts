import { checkTrip, type Holiday, type TripCheck } from '@/lib/domain/check';
import type { TripView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { badInput } from '../http';
import { mutateTrip, requireTrip } from '../trips/mutate';
import type { Dismissal } from '../trips/schemas';
import { loadTripView, readTogether } from '../trips/view';
import { lacksHolidays, publicHolidays } from './holidays';
import { addDismissed, deleteDismissed, findDismissed, findOpeningHours } from './queries';

/** What may go wrong on a trip, for its members. It asks no other service. */
export async function getTripCheck(userId: string, tripId: string): Promise<TripCheck> {
  return (await getTripAndCheck(userId, tripId)).check;
}

/** Both from the same moment. */
export function getTripAndCheck(userId: string, tripId: string): Promise<{ trip: TripView; check: TripCheck }> {
  return readTogether(async (tx) => {
    const trip = await loadTripView(tx, await requireTrip(tx, userId, tripId));
    const { findings, notChecked } = await check(tx, trip);
    const dismissed = await findDismissed(tx, tripId);
    return { trip, check: { findings: findings.map((finding) => ({ ...finding, dismissed: dismissed.has(finding.key) })), notChecked } };
  });
}

/** For everyone on the trip. Only what is found right now can be dismissed, so that nothing else is ever stored. */
export function dismissFinding(userId: string, tripId: string, { version, key, dismissed }: Dismissal): Promise<TripView> {
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    if (!dismissed) return deleteDismissed(tx, tripId, key);
    const { findings } = await check(tx, await loadTripView(tx, trip));
    if (!findings.some((finding) => finding.key === key)) badInput([{ path: 'key', code: 'unknown' }]);
    await addDismissed(tx, tripId, key);
  });
}

async function check(tx: Tx, trip: TripView) {
  const holidays = new Map<string, Holiday[]>();
  for (const countryCode of new Set(trip.stops.map(({ city }) => city.countryCode))) {
    const known = publicHolidays(countryCode, trip.startDate, trip.endDate);
    if (known) holidays.set(countryCode, known);
  }
  const incompleteHolidays = new Set([...holidays.keys()].filter(lacksHolidays));
  return checkTrip(trip, { hours: await findOpeningHours(tx, trip.id), holidays, incompleteHolidays });
}

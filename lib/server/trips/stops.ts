import { addDays, nightsBetween } from '@/lib/domain/dates';
import { unplannedNights, type StopNights } from '@/lib/domain/itinerary';
import type { TripView } from '@/lib/domain/types';
import { findCityIds } from '../catalogue/cityIds';
import type { Tx } from '../db/client';
import { stops } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { countActivities } from './activityQueries';
import { countEnteredLegs, dropBrokenLegs } from './legs';
import { mutateTrip, requireConfirm } from './mutate';
import {
  deleteStop,
  findStops,
  insertStops,
  setOrder,
  setStopNights,
  updateTripRow,
  type StopRow,
  type TripRow,
} from './queries';
import { MAX_NIGHTS, MAX_STOPS, type NewStop, type StopChanges, type StopOrder, type StopRemoval } from './schemas';

/** Adds a city at the end of the route. */
export function addStop(userId: string, tripId: string, input: NewStop): Promise<TripView> {
  const { version, ...stop } = input;
  return mutateTrip(userId, tripId, version, 'edit', (tx, trip) => appendStop(tx, trip, stop));
}

/** Within a change to the trip. */
export async function appendStop(tx: Tx, trip: TripRow, stop: Omit<NewStop, 'version'>): Promise<void> {
  const { confirm, cityKey, nights } = stop;
  const route = await findStops(tx, trip.id);
  if (route.length >= MAX_STOPS) throw new AppError('LIMIT_REACHED', { max: MAX_STOPS });
  const cityId = (await findCityIds(tx, [cityKey])).get(cityKey);
  if (!cityId) return badInput([{ path: 'cityKey', code: 'unknown' }]);
  await makeRoom(tx, trip, route, nights, confirm);
  await insertStops(tx, trip.id, [{ cityId, nights }], route.length);
}

export function updateStop(userId: string, tripId: string, stopId: string, input: StopChanges): Promise<TripView> {
  const { version, confirm, nights } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    const route = await findStops(tx, tripId);
    const stop = requireStop(route, stopId);
    await makeRoom(tx, trip, route, nights - stop.nights, confirm);
    const count = await setStopNights(tx, [{ id: stop.id, nights }]);
    if (count > 0) requireConfirm(confirm, { kind: 'unschedule', count });
  });
}

export function removeStop(userId: string, tripId: string, stopId: string, input: StopRemoval): Promise<TripView> {
  return mutateTrip(userId, tripId, input.version, 'edit', async (tx) => {
    const route = await findStops(tx, tripId);
    const stop = requireStop(route, stopId);
    const activities = await countActivities(tx, stop.id);
    const legs = await countEnteredLegs(tx, stop.id);
    // One question for all of it, because agreeing to it is agreeing to everything.
    if (activities > 0) requireConfirm(input.confirm, { kind: 'removeStop', activities, ...(legs > 0 && { legs }) });
    else if (legs > 0) requireConfirm(input.confirm, { kind: 'dropLegs', count: legs });
    await deleteStop(tx, stop.id);
    await setOrder(tx, stops, route.filter((other) => other !== stop).map(({ id }) => id));
  });
}

/** `stopIds` must be exactly the trip's stops, in the new order. Asks before it separates two whose travel has times or a cost. */
export function orderStops(userId: string, tripId: string, input: StopOrder): Promise<TripView> {
  const { version, confirm, stopIds } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    const wanted = new Set(stopIds);
    const route = await findStops(tx, tripId);
    const same = stopIds.length === route.length && route.every(({ id }) => wanted.has(id));
    if (!same) badInput([{ path: 'stopIds', code: 'mismatch' }]);
    await setOrder(tx, stops, stopIds);
    const count = await dropBrokenLegs(tx, tripId);
    if (count > 0) requireConfirm(confirm, { kind: 'dropLegs', count });
  });
}

/** Makes the trip longer if `extraNights` more do not fit, once the traveller agrees. */
async function makeRoom(
  tx: Tx,
  trip: TripRow,
  route: StopNights[],
  extraNights: number,
  confirm: boolean | undefined,
): Promise<void> {
  const nights = extraNights - unplannedNights(trip.startDate, trip.endDate, route);
  if (nights <= 0) return;
  if (nightsBetween(trip.startDate, trip.endDate) + nights > MAX_NIGHTS) badInput([{ path: 'nights', code: 'too_big' }]);
  requireConfirm(confirm, { kind: 'extend', nights });
  await updateTripRow(tx, trip.id, { endDate: addDays(trip.endDate, nights) });
}

/** NOT_FOUND for a stop that is not on the trip's route. */
export function requireStop(route: StopRow[], id: string): StopRow {
  const stop = route.find((candidate) => candidate.id === id);
  if (!stop) throw new AppError('NOT_FOUND');
  return stop;
}

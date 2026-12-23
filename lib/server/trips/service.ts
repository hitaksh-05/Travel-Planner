import { addDays, nightsBetween, type DateStr } from '@/lib/domain/dates';
import { trimToNights } from '@/lib/domain/itinerary';
import type { TripView } from '@/lib/domain/types';
import { requireCityIds } from '../catalogue/cityIds';
import { getDb, type Tx } from '../db/client';
import { AppError } from '../errors';
import { badInput } from '../http';
import { isTripDate } from '../inputs';
import { latestInrRate } from '../rates/service';
import { lockTrip, mutateTrip, requireConfirm, requireTrip } from './mutate';
import {
  deleteTripRow,
  findStops,
  findTripByToken,
  insertStops,
  insertTrip,
  setStopNights,
  updateTripRow,
} from './queries';
import { MAX_STOPS, windowProblem, type NewTrip, type TripChanges } from './schemas';
import { loadTripView, readTogether } from './view';

export function getTrip(userId: string, tripId: string): Promise<TripView> {
  return readTogether(async (tx) => loadTripView(tx, await requireTrip(tx, userId, tripId)));
}

/**
 * The trip this person already made with the token, if any. For copies: what
 * was copied may be gone when the request is sent again.
 */
export function findCreatedTrip(userId: string, clientToken: string): Promise<TripView | undefined> {
  return readTogether(async (tx) => {
    const id = await findTripByToken(tx, userId, clientToken);
    return id === undefined ? undefined : loadTripView(tx, await requireTrip(tx, userId, id));
  });
}

/**
 * `inrRate` is for a copy that keeps the original's; others get the latest.
 * Sending the same `clientToken` again returns the trip as it is now. `fill` can
 * add more to a new trip and its stops; if it throws, there is no trip.
 */
export async function createTrip(
  user: { id: string; currency: string },
  input: NewTrip & { inrRate?: number },
  fill?: (tx: Tx, tripId: string) => Promise<void>,
): Promise<TripView> {
  const { stops = [], currency = user.currency, ...details } = input;
  requireWindow(input.startDate, input.endDate);
  // Dates that were typed in are checked already. The end of a copy is worked out from its start.
  requireStartInRange(input.endDate);
  if (stops.length > MAX_STOPS) throw new AppError('LIMIT_REACHED', { max: MAX_STOPS });
  const planned = stops.reduce((sum, stop) => sum + stop.nights, 0);
  if (planned > nightsBetween(input.startDate, input.endDate)) badInput([{ path: 'stops', code: 'too_many_nights' }]);
  const inrRate = input.inrRate ?? (await latestInrRate(currency)).rate;

  return getDb().transaction(async (tx) => {
    const trip = await insertTrip(tx, { ...details, currency, inrRate, createdBy: user.id });
    if (trip.isNew) {
      const cityIds = await requireCityIds(tx, 'stops', stops);
      await insertStops(tx, trip.id, stops.map(({ nights }, i) => ({ cityId: cityIds[i], nights })));
      await fill?.(tx, trip.id);
    }
    return loadTripView(tx, await requireTrip(tx, user.id, trip.id));
  });
}

/** Changes only what was sent. A new start date alone moves the whole trip. */
export function updateTrip(userId: string, tripId: string, input: TripChanges): Promise<TripView> {
  const { version, confirm, ...changes } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    if (Object.keys(changes).length === 0) return;
    const nights = nightsBetween(trip.startDate, trip.endDate);
    const startDate = changes.startDate ?? trip.startDate;
    const endDate = changes.endDate ?? addDays(startDate, nights);
    requireWindow(startDate, endDate);
    if (changes.startDate) requireStartInRange(endDate);
    await updateTripRow(tx, tripId, { ...changes, startDate, endDate });
    await fitStops(tx, tripId, nightsBetween(startDate, endDate), confirm);
  });
}

/** Takes nights off the last stops if the trip has become too short for them. */
async function fitStops(tx: Tx, tripId: string, tripNights: number, confirm: boolean | undefined): Promise<void> {
  const before = await findStops(tx, tripId);
  const fitted = trimToNights(before, tripNights);
  const shorter = fitted.filter(({ nights }, i) => nights < before[i].nights);
  if (shorter.length === 0) return;
  const unscheduled = await setStopNights(tx, shorter);
  const from = new Map(before.map(({ id, nights }) => [id, nights]));
  requireConfirm(confirm, {
    kind: 'shorten',
    stops: shorter.map(({ id, nights }) => ({ id, from: from.get(id)!, to: nights })),
    unscheduled,
  });
}

export async function deleteTrip(userId: string, tripId: string, version: number): Promise<void> {
  await getDb().transaction(async (tx) => {
    await lockTrip(tx, userId, tripId, version, 'own');
    await deleteTripRow(tx, tripId);
  });
}

/** For an end that was worked out from a start, which is then what has to change. */
function requireStartInRange(end: DateStr): void {
  if (!isTripDate(end)) badInput([{ path: 'startDate', code: 'too_late' }]);
}

function requireWindow(start: DateStr, end: DateStr): void {
  const code = windowProblem(start, end);
  if (code) badInput([{ path: 'endDate', code }]);
}

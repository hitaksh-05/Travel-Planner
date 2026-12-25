import { inrToMinor } from '@/lib/domain/money';
import type { TripView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { plannedActivities } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { isId } from '../inputs';
import {
  countActivities,
  deletePlannedActivity,
  findCatalogueActivity,
  findOrderedIds,
  findPlannedActivity,
  insertPlannedActivities,
  nextPosition,
  updatePlannedActivity,
} from './activityQueries';
import { mutateTrip } from './mutate';
import { findStops, setOrder, type StopRow, type TripRow } from './queries';
import { MAX_ACTIVITIES, type ActivityChanges, type ActivityOrder, type NewActivity } from './schemas';
import { requireStop } from './stops';

// Order: a day shows its timed activities by time and then the others by
// position; unscheduled ones go by position alone. Whatever joins one of these
// orders goes to its end, so positions in it are never equal. Gaps do not matter.

export function addActivity(userId: string, tripId: string, stopId: string, input: NewActivity): Promise<TripView> {
  const { version, ...activity } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    await appendActivity(tx, trip, requireStop(await findStops(tx, tripId), stopId), activity);
  });
}

/** Within a change to the trip. */
export async function appendActivity(tx: Tx, trip: TripRow, stop: StopRow, activity: Omit<NewActivity, 'version'>): Promise<void> {
  const { activityKey, name, ...details } = activity;
  if ((await countActivities(tx, stop.id)) >= MAX_ACTIVITIES) {
    throw new AppError('LIMIT_REACHED', { max: MAX_ACTIVITIES });
  }
  requireDay(details.dayOffset, stop.nights);
  const position = await nextPosition(tx, stop.id, details.dayOffset);
  const own = activityKey === undefined ? { name: name! } : await fromCatalogue(tx, trip, stop, activityKey);
  await insertPlannedActivities(tx, [{ ...own, ...details, stopId: stop.id, position }]);
}

/** The catalogue's costs are per person. */
async function fromCatalogue(tx: Tx, trip: TripRow, stop: StopRow, key: string) {
  const found = await findCatalogueActivity(tx, stop.cityId, key);
  if (!found) return badInput([{ path: 'activityKey', code: 'unknown' }]);
  const { costInr, ...copied } = found;
  const costMinor = costInr === null ? null : inrToMinor(costInr, trip.currency, trip.inrRate);
  return { ...copied, costMinor, costBasis: 'person' as const };
}

export function updateActivity(
  userId: string,
  tripId: string,
  activityId: string,
  input: ActivityChanges,
): Promise<TripView> {
  const { version, ...changes } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    const activity = await requireActivity(tx, tripId, activityId);
    if (activity.activityId !== null) {
      const fixed = (['name', 'category'] as const).filter((field) => changes[field] !== undefined);
      if (fixed.length > 0) badInput(fixed.map((path) => ({ path, code: 'custom_only' })));
    }
    if (Object.keys(changes).length === 0) return;
    const { dayOffset = activity.dayOffset, startTime = activity.startTime } = changes;
    if (dayOffset !== activity.dayOffset) requireDay(dayOffset, activity.nights);

    const timeAddedOrRemoved = dayOffset !== null && (startTime === null) !== (activity.startTime === null);
    const joins = dayOffset !== activity.dayOffset || timeAddedOrRemoved;
    const position = joins ? await nextPosition(tx, activity.stopId, dayOffset) : undefined;
    await updatePlannedActivity(tx, activity.id, { ...changes, position });
  });
}

export function removeActivity(userId: string, tripId: string, activityId: string, version: number): Promise<TripView> {
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    await deletePlannedActivity(tx, (await requireActivity(tx, tripId, activityId)).id);
  });
}

/**
 * `activityIds` must be exactly the untimed activities of that day, in the new
 * order. Without a day, they are all unscheduled ones of the stop.
 */
export function orderActivities(
  userId: string,
  tripId: string,
  stopId: string,
  input: ActivityOrder,
): Promise<TripView> {
  const { version, dayOffset, activityIds } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    const stop = requireStop(await findStops(tx, tripId), stopId);
    requireDay(dayOffset, stop.nights);
    const wanted = new Set(activityIds);
    const current = await findOrderedIds(tx, stop.id, dayOffset);
    const same = activityIds.length === current.length && current.every((id) => wanted.has(id));
    if (!same) badInput([{ path: 'activityIds', code: 'mismatch' }]);
    await setOrder(tx, plannedActivities, activityIds);
  });
}

/** A stop's days run from 0, its arrival, to its departure. */
function requireDay(dayOffset: number | null, nights: number): void {
  if (dayOffset !== null && dayOffset > nights) badInput([{ path: 'dayOffset', code: 'too_big' }]);
}

async function requireActivity(tx: Tx, tripId: string, id: string) {
  const activity = isId(id) ? await findPlannedActivity(tx, tripId, id) : undefined;
  if (!activity) throw new AppError('NOT_FOUND');
  return activity;
}

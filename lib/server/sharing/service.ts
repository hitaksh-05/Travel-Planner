import { randomBytes } from 'node:crypto';
import { computeBudget } from '@/lib/domain/budget';
import { addDays, nightsBetween } from '@/lib/domain/dates';
import { layoutStops } from '@/lib/domain/itinerary';
import { legsBetween } from '@/lib/domain/travel';
import type { SharedTrip, TripView } from '@/lib/domain/types';
import { AppError } from '../errors';
import { hasVisible } from '../inputs';
import { insertPlannedActivities } from '../trips/activityQueries';
import { insertLegs } from '../trips/legs';
import { mutateTrip } from '../trips/mutate';
import { findStops, updateTripRow } from '../trips/queries';
import { MAX_TITLE, type TripCopy } from '../trips/schemas';
import { createTrip, findCreatedTrip } from '../trips/service';
import { readTogether } from '../trips/view';
import { findSharedActivities, findSharedLegs, findSharedStops, findSharedTrip } from './queries';

const COPY_SUFFIX = ' (copy)';

/** Opens the trip to anyone with its link. A trip keeps the key it got the first time. */
export async function publishTrip(
  user: { id: string; emailConfirmed: boolean },
  tripId: string,
  version: number,
): Promise<TripView> {
  if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
  return mutateTrip(user.id, tripId, version, 'own', async (tx, trip) => {
    await updateTripRow(tx, tripId, { isPublic: true, shareKey: trip.shareKey ?? newShareKey() });
  });
}

export function unpublishTrip(userId: string, tripId: string, version: number): Promise<TripView> {
  return mutateTrip(userId, tripId, version, 'own', (tx) => updateTripRow(tx, tripId, { isPublic: false }));
}

/** 192 random bits. */
function newShareKey(): string {
  return randomBytes(24).toString('base64url');
}

/** What anyone with the link may see. Every field is named, so that a new one stays private until it is added here. */
export async function getSharedTrip(shareKey: string): Promise<SharedTrip> {
  const { trip, stops, legs } = await loadShared(shareKey);
  const spans = layoutStops(trip.startDate, stops);
  // As if there were no expenses and both estimates were on. Adding expenses would reveal
  // their sum, and a missing estimate would reveal that the owner has entered one.
  const { totalMinor, unpricedActivities } = computeBudget({
    startDate: trip.startDate,
    endDate: trip.endDate,
    travellers: trip.travellers,
    currency: trip.currency,
    inrRate: trip.inrRate,
    estimateAccommodation: true,
    estimateFood: true,
    targetMinor: null,
    stops,
    expenses: [],
  });
  return {
    title: trip.title,
    note: trip.note,
    coverUrl: trip.coverUrl,
    startDate: trip.startDate,
    endDate: trip.endDate,
    travellers: trip.travellers,
    currency: trip.currency,
    ownerName: trip.ownerName,
    totalMinor,
    unpricedActivities,
    stops: stops.map(({ city, activities }, i) => ({
      city,
      arrival: spans[i].arrival,
      departure: spans[i].departure,
      activities: activities.map((activity) => ({
        activityKey: activity.activityKey,
        name: activity.name,
        category: activity.category,
        imageUrl: activity.imageUrl,
        dayOffset: activity.dayOffset,
        startTime: activity.startTime,
        durationMin: activity.durationMin,
        costMinor: activity.costMinor,
        costBasis: activity.costBasis,
        position: activity.position,
        source: activity.source,
      })),
    })),
    legs: legsBetween(stops, legs).map(({ km, mode, estimatedMinutes }) => ({ km, mode, estimatedMinutes })),
  };
}

/** A new private trip with the cities, nights, activities, ways to travel, travellers, currency and rate of a shared one. */
export async function copySharedTrip(
  user: { id: string; currency: string },
  shareKey: string,
  { startDate, clientToken }: TripCopy,
): Promise<TripView> {
  const existing = await findCreatedTrip(user.id, clientToken);
  if (existing) return existing;
  const { trip, stops, legs } = await loadShared(shareKey);
  const copy = {
    title: copyTitle(trip.title),
    coverUrl: trip.coverUrl,
    startDate,
    endDate: addDays(startDate, nightsBetween(trip.startDate, trip.endDate)),
    travellers: trip.travellers,
    currency: trip.currency,
    inrRate: trip.inrRate,
    stops: stops.map(({ city, nights }) => ({ cityKey: city.key, nights })),
    clientToken,
  };
  return createTrip(user, copy, async (tx, tripId) => {
    const added = await findStops(tx, tripId);
    const planned = stops.flatMap(({ activities }, i) =>
      activities.map((activity) => ({
        stopId: added[i].id,
        activityId: activity.activityId,
        name: activity.name,
        category: activity.category,
        imageUrl: activity.imageUrl,
        dayOffset: activity.dayOffset,
        startTime: activity.startTime,
        durationMin: activity.durationMin,
        costMinor: activity.costMinor,
        costBasis: activity.costBasis,
        position: activity.position,
      })),
    );
    await insertPlannedActivities(tx, planned);
    const copyOf = new Map(stops.map(({ id }, i) => [id, added[i].id]));
    await insertLegs(
      tx,
      legs.map(({ fromStopId, toStopId, mode }) => ({
        tripId,
        fromStopId: copyOf.get(fromStopId)!,
        toStopId: copyOf.get(toStopId)!,
        mode,
      })),
    );
  });
}

/** For the server only: it has ids. NOT_FOUND for any key that opens nothing, whatever the reason. */
function loadShared(shareKey: string) {
  return readTogether(async (tx) => {
    // PostgreSQL would fail on some characters, which must not look different.
    const trip = /^[\w-]{1,64}$/.test(shareKey) ? await findSharedTrip(tx, shareKey) : undefined;
    if (!trip) throw new AppError('NOT_FOUND');
    const rows = await findSharedStops(tx, trip.id);
    const activitiesOf = Map.groupBy(await findSharedActivities(tx, trip.id), ({ stopId }) => stopId);
    const chosen = await findSharedLegs(tx, trip.id);
    const unknown = { minutes: null, depart: null, arrive: null, costMinor: null };
    const legs = chosen.map((leg) => ({ ...leg, ...unknown }));
    return { trip, legs, stops: rows.map((stop) => ({ ...stop, activities: activitiesOf.get(stop.id) ?? [] })) };
  });
}

/** Shortens a long title so that the suffix fits, by whole characters as people see them. */
function copyTitle(title: string): string {
  const room = MAX_TITLE - COPY_SUFFIX.length;
  let kept = '';
  let left = room;
  for (const { segment } of new Intl.Segmenter().segment(title)) {
    left -= [...segment].length;
    if (left < 0) break;
    kept += segment;
  }
  // One such character can be longer than all the room there is, and then has to be cut.
  if (!hasVisible(kept)) kept = [...title].slice(0, room).join('');
  return kept.trimEnd() + COPY_SUFFIX;
}

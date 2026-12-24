import { and, asc, eq } from 'drizzle-orm';
import { citySummaryFields } from '../catalogue/queries';
import type { Tx } from '../db/client';
import { activities, cities, plannedActivities, stops, tripLegs, tripMembers, trips, users } from '../db/schema';
import { areNeighbours } from '../trips/legs';
import { activityOrder } from '../trips/view';

/*
 * What a shared trip shows and what a copy takes over. Private columns are not
 * read at all: no expenses, target, activity notes, email, estimate switches, or
 * times and costs of travel.
 */

/** The published trip with this key. */
export async function findSharedTrip(tx: Tx, shareKey: string) {
  const [row] = await tx
    .select({
      id: trips.id,
      title: trips.title,
      note: trips.note,
      coverUrl: trips.coverUrl,
      startDate: trips.startDate,
      endDate: trips.endDate,
      travellers: trips.travellers,
      currency: trips.currency,
      inrRate: trips.inrRate,
      ownerName: users.name,
    })
    .from(trips)
    .innerJoin(tripMembers, and(eq(tripMembers.tripId, trips.id), eq(tripMembers.role, 'owner')))
    .innerJoin(users, eq(users.id, tripMembers.userId))
    .where(and(eq(trips.shareKey, shareKey), eq(trips.isPublic, true)));
  return row;
}

/** In route order. */
export function findSharedStops(tx: Tx, tripId: string) {
  return tx
    .select({ id: stops.id, nights: stops.nights, dailyCostInr: cities.dailyCostInr, city: citySummaryFields })
    .from(stops)
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .where(eq(stops.tripId, tripId))
    .orderBy(asc(stops.position));
}

/** Only what was chosen, and only between neighbours. */
export function findSharedLegs(tx: Tx, tripId: string) {
  return tx
    .select({ fromStopId: tripLegs.fromStopId, toStopId: tripLegs.toStopId, mode: tripLegs.mode })
    .from(tripLegs)
    .where(and(eq(tripLegs.tripId, tripId), areNeighbours));
}

export function findSharedActivities(tx: Tx, tripId: string) {
  const planned = plannedActivities;
  return tx
    .select({
      stopId: planned.stopId,
      activityId: planned.activityId,
      activityKey: activities.key,
      name: planned.name,
      category: planned.category,
      imageUrl: planned.imageUrl,
      dayOffset: planned.dayOffset,
      startTime: planned.startTime,
      durationMin: planned.durationMin,
      costMinor: planned.costMinor,
      costBasis: planned.costBasis,
      position: planned.position,
      source: activities.source,
    })
    .from(planned)
    .innerJoin(stops, eq(stops.id, planned.stopId))
    .leftJoin(activities, eq(activities.id, planned.activityId))
    .where(eq(stops.tripId, tripId))
    .orderBy(...activityOrder);
}

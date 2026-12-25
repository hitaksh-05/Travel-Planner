import { asc, eq, sql } from 'drizzle-orm';
import { computeBudget, legExpenses } from '@/lib/domain/budget';
import { layoutStops, unplannedNights } from '@/lib/domain/itinerary';
import { legsBetween } from '@/lib/domain/travel';
import type { ExpenseView, PlannedActivity, TripView } from '@/lib/domain/types';
import { citySummaryFields } from '../catalogue/queries';
import { getDb, type Tx } from '../db/client';
import { activities, cities, expenses, plannedActivities, stops, tripMembers } from '../db/schema';
import { findLegs } from './legs';
import type { TripRow } from './queries';

/** Reads that belong together, all from the same moment. */
export function readTogether<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(work, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

/** Everything a member sees of a trip, with its dates and budget worked out. */
export async function loadTripView(tx: Tx, trip: TripRow): Promise<TripView> {
  const { startDate, endDate } = trip;
  const stopRows = await findStopDetails(tx, trip.id);
  const activityRows = await findActivities(tx, trip.id);
  const expenseRows = await findExpenses(tx, trip.id);
  const legs = legsBetween(stopRows, await findLegs(tx, trip.id));

  const spans = layoutStops(startDate, stopRows);
  const stopActivities = new Map<string, PlannedActivity[]>(stopRows.map(({ id }) => [id, []]));
  for (const { stopId, ...activity } of activityRows) stopActivities.get(stopId)?.push(activity);

  return {
    id: trip.id,
    title: trip.title,
    note: trip.note,
    coverUrl: trip.coverUrl,
    startDate,
    endDate,
    travellers: trip.travellers,
    currency: trip.currency,
    targetMinor: trip.targetMinor,
    estimateAccommodation: trip.estimateAccommodation,
    estimateFood: trip.estimateFood,
    isPublic: trip.isPublic,
    // It opens the trip again once the owner publishes it again, so until then only they have it.
    shareKey: trip.isPublic || trip.role === 'owner' ? trip.shareKey : null,
    version: trip.version,
    role: trip.role,
    memberCount: await tx.$count(tripMembers, eq(tripMembers.tripId, trip.id)),
    stops: stopRows.map(({ id, nights, city }, i) => ({
      id,
      nights,
      arrival: spans[i].arrival,
      departure: spans[i].departure,
      city,
      activities: stopActivities.get(id)!,
    })),
    legs,
    expenses: expenseRows,
    unplannedNights: unplannedNights(startDate, endDate, stopRows),
    budget: computeBudget({
      ...trip,
      stops: stopRows.map((stop) => ({ ...stop, activities: stopActivities.get(stop.id)! })),
      expenses: [...expenseRows, ...legExpenses(legs, spans)],
    }),
  };
}

/** PostgreSQL puts empty days and times last. Without a day, only the position counts. */
export const activityOrder = [
  asc(plannedActivities.dayOffset),
  sql`case when ${plannedActivities.dayOffset} is not null then ${plannedActivities.startTime} end`,
  asc(plannedActivities.position),
  asc(plannedActivities.id),
];

function findStopDetails(tx: Tx, tripId: string) {
  return tx
    .select({ id: stops.id, nights: stops.nights, dailyCostInr: cities.dailyCostInr, city: citySummaryFields })
    .from(stops)
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .where(eq(stops.tripId, tripId))
    .orderBy(asc(stops.position));
}

function findActivities(tx: Tx, tripId: string): Promise<(PlannedActivity & { stopId: string })[]> {
  const planned = plannedActivities;
  return tx
    .select({
      stopId: planned.stopId,
      id: planned.id,
      activityKey: activities.key,
      name: planned.name,
      category: planned.category,
      imageUrl: planned.imageUrl,
      dayOffset: planned.dayOffset,
      startTime: planned.startTime,
      durationMin: planned.durationMin,
      costMinor: planned.costMinor,
      costBasis: planned.costBasis,
      note: planned.note,
      position: planned.position,
      lat: activities.lat,
      lng: activities.lng,
      source: activities.source,
    })
    .from(planned)
    .innerJoin(stops, eq(stops.id, planned.stopId))
    .leftJoin(activities, eq(activities.id, planned.activityId))
    .where(eq(stops.tripId, tripId))
    .orderBy(...activityOrder);
}

function findExpenses(tx: Tx, tripId: string): Promise<ExpenseView[]> {
  return tx
    .select({
      id: expenses.id,
      title: expenses.title,
      category: expenses.category,
      amountMinor: expenses.amountMinor,
      date: expenses.date,
    })
    .from(expenses)
    .where(eq(expenses.tripId, tripId))
    .orderBy(sql`${expenses.date} asc nulls last`, asc(expenses.createdAt), asc(expenses.id));
}

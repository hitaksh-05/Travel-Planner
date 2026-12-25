import { and, asc, eq, exists, inArray, or, sql, type SQL } from 'drizzle-orm';
import { computeBudget, type BudgetInput } from '@/lib/domain/budget';
import type { CitySummary, TripSummary } from '@/lib/domain/types';
import { citySummaryFields } from '../catalogue/queries';
import type { Tx } from '../db/client';
import { cities, expenses, plannedActivities, stops, tripMembers, trips } from '../db/schema';
import { contains } from '../db/search';
import { findLegCosts } from './legs';
import { readTogether } from './view';

/** A person's trips, soonest first. Five queries, however many trips there are. */
export function listTrips(userId: string, search: { q?: string }): Promise<TripSummary[]> {
  return readTogether(async (tx) => {
    const rows = await findTrips(tx, userId, search.q);
    if (rows.length === 0) return [];
    const ids = rows.map(({ id }) => id);
    const stopsOf = Map.groupBy(await findStops(tx, ids), (stop) => stop.tripId);
    const costsOf = Map.groupBy(await sumActivities(tx, ids), (cost) => cost.stopId);
    const expensesOf = Map.groupBy(await sumExpenses(tx, ids), (expense) => expense.tripId);
    const travelOf = Map.groupBy(await findLegCosts(tx, ids), (travel) => travel.tripId);

    return rows.map(({ inrRate, estimateAccommodation, estimateFood, ...trip }) => {
      const route = stopsOf.get(trip.id) ?? [];
      const input: BudgetInput = {
        ...trip,
        inrRate,
        estimateAccommodation,
        estimateFood,
        stops: route.map((stop) => ({ ...stop, activities: costsOf.get(stop.id) ?? [] })),
        expenses: [...(expensesOf.get(trip.id) ?? []), ...(travelOf.get(trip.id) ?? [])],
      };
      const cityList: CitySummary[] = route.map(({ city }) => city);
      return {
        ...trip,
        totalMinor: computeBudget(input).totalMinor,
        // `computeBudget` cannot count them, because it gets sums.
        unpricedActivities: route.flatMap(({ id }) => costsOf.get(id) ?? []).reduce((sum, { unpriced }) => sum + unpriced, 0),
        cities: cityList,
      };
    });
  });
}

function findTrips(tx: Tx, userId: string, q: string | undefined) {
  return tx
    .select({
      id: trips.id,
      title: trips.title,
      coverUrl: trips.coverUrl,
      startDate: trips.startDate,
      endDate: trips.endDate,
      travellers: trips.travellers,
      currency: trips.currency,
      targetMinor: trips.targetMinor,
      isPublic: trips.isPublic,
      version: trips.version,
      role: tripMembers.role,
      memberCount: tx.$count(sql`${tripMembers} as others`, sql`others.trip_id = ${trips.id}`),
      inrRate: trips.inrRate,
      estimateAccommodation: trips.estimateAccommodation,
      estimateFood: trips.estimateFood,
    })
    .from(trips)
    .innerJoin(tripMembers, eq(tripMembers.tripId, trips.id))
    .where(and(eq(tripMembers.userId, userId), q ? mentions(tx, q) : undefined))
    .orderBy(asc(trips.startDate), asc(trips.endDate), asc(trips.id));
}

/** The text is in the trip's title or note, or names one of its cities. */
function mentions(tx: Tx, text: string): SQL | undefined {
  const names = [cities.name, cities.countryName, sql`array_to_string(${cities.aliases}, ' ')`];
  const visits = tx
    .select({ id: stops.id })
    .from(stops)
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .where(and(eq(stops.tripId, trips.id), or(...names.map((name) => contains(name, text)))));
  return or(contains(trips.title, text), contains(trips.note, text), exists(visits));
}

function findStops(tx: Tx, tripIds: string[]) {
  return tx
    .select({
      tripId: stops.tripId,
      id: stops.id,
      nights: stops.nights,
      dailyCostInr: cities.dailyCostInr,
      city: citySummaryFields,
    })
    .from(stops)
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .where(inArray(stops.tripId, tripIds))
    .orderBy(asc(stops.position));
}

// Sums stand in for single items here: only the trip's total is needed, not its days.

function sumActivities(tx: Tx, tripIds: string[]) {
  return tx
    .select({
      stopId: plannedActivities.stopId,
      dayOffset: sql<null>`null`,
      costBasis: plannedActivities.costBasis,
      costMinor: sql<number | null>`sum(${plannedActivities.costMinor})`.mapWith(Number),
      unpriced: sql`count(*) filter (where ${plannedActivities.costMinor} is null)`.mapWith(Number),
    })
    .from(plannedActivities)
    .innerJoin(stops, eq(stops.id, plannedActivities.stopId))
    .where(inArray(stops.tripId, tripIds))
    .groupBy(plannedActivities.stopId, plannedActivities.costBasis);
}

function sumExpenses(tx: Tx, tripIds: string[]) {
  return tx
    .select({
      tripId: expenses.tripId,
      category: expenses.category,
      date: sql<null>`null`,
      amountMinor: sql`sum(${expenses.amountMinor})`.mapWith(Number),
    })
    .from(expenses)
    .where(inArray(expenses.tripId, tripIds))
    .groupBy(expenses.tripId, expenses.category);
}

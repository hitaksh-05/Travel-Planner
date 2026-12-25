import { and, eq, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { convertMinor, MAX_AMOUNT } from '@/lib/domain/money';
import { distanceKm, realMinutes, suggestMode, type LegView, type LocalMoment } from '@/lib/domain/travel';
import type { TripView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { cities, stops, tripLegs, trips } from '../db/schema';
import { badInput } from '../http';
import { latestRateBetween } from '../rates/service';
import { mutateTrip, requireConfirm } from './mutate';
import { findStops } from './queries';
import type { LegChanges } from './schemas';

/** Whether the second stop of a leg still comes right after the first. */
export const areNeighbours = sql<boolean>`exists (
  select from ${stops} a join ${stops} b on b.trip_id = a.trip_id and b.position = a.position + 1
  where a.id = ${tripLegs.fromStopId} and b.id = ${tripLegs.toStopId})`;

/** It has times or a cost, which only the traveller knows. */
const wasEntered = or(isNotNull(tripLegs.departDate), isNotNull(tripLegs.arriveDate), isNotNull(tripLegs.costMinor));

const costFields = { costMinor: tripLegs.costMinor, costCurrency: tripLegs.costCurrency, currency: trips.currency };
interface StoredCost {
  costMinor: number | null;
  costCurrency: string | null;
  /** Of the trip. */
  currency: string;
}

/** The costs in the currency of their trip, which can be another one than they were entered in. */
async function inTripCurrency(tx: Tx, rows: StoredCost[]): Promise<(number | null)[]> {
  const rates = new Map<string, number>();
  const costs: (number | null)[] = [];
  for (const { costMinor, costCurrency, currency } of rows) {
    if (costMinor === null || costCurrency === null || costCurrency === currency) {
      costs.push(costMinor);
      continue;
    }
    const pair = `${costCurrency}:${currency}`;
    const rate = rates.get(pair) ?? (await latestRateBetween(tx, costCurrency, currency)).rate;
    rates.set(pair, rate);
    costs.push(convertMinor(costMinor, costCurrency, currency, rate));
  }
  return costs;
}

/** Stores every cost of travel in the currency that the trip has now. */
export async function convertLegCosts(tx: Tx, tripId: string): Promise<void> {
  const rows = await tx
    .select({ id: tripLegs.fromStopId, ...costFields })
    .from(tripLegs)
    .innerJoin(trips, eq(trips.id, tripLegs.tripId))
    .where(and(eq(tripLegs.tripId, tripId), isNotNull(tripLegs.costMinor)));
  const costs = await inTripCurrency(tx, rows);
  for (const [i, { id, currency }] of rows.entries()) {
    if (costs[i]! > MAX_AMOUNT) badInput([{ path: 'currency', code: 'amount_too_big' }]);
    await tx.update(tripLegs).set({ costMinor: costs[i], costCurrency: currency }).where(eq(tripLegs.fromStopId, id));
  }
}

/** What was chosen or entered for neighbouring stops. */
export async function findLegs(tx: Tx, tripId: string): Promise<Omit<LegView, 'km' | 'estimatedMinutes'>[]> {
  const [toStops, toCities] = [alias(stops, 'to_stops'), alias(cities, 'to_cities')];
  const rows = await tx
    .select({
      fromStopId: tripLegs.fromStopId,
      toStopId: tripLegs.toStopId,
      mode: tripLegs.mode,
      departDate: tripLegs.departDate,
      departTime: tripLegs.departTime,
      arriveDate: tripLegs.arriveDate,
      arriveTime: tripLegs.arriveTime,
      ...costFields,
      fromZone: cities.timeZone,
      toZone: toCities.timeZone,
    })
    .from(tripLegs)
    .innerJoin(trips, eq(trips.id, tripLegs.tripId))
    .innerJoin(stops, eq(stops.id, tripLegs.fromStopId))
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .innerJoin(toStops, eq(toStops.id, tripLegs.toStopId))
    .innerJoin(toCities, eq(toCities.id, toStops.cityId))
    .where(and(eq(tripLegs.tripId, tripId), areNeighbours));
  const costs = await inTripCurrency(tx, rows);
  return rows.map(({ fromStopId, toStopId, mode, fromZone, toZone, ...row }, i) => {
    const depart = moment(row.departDate, row.departTime);
    const arrive = moment(row.arriveDate, row.arriveTime);
    const minutes = depart && arrive && realMinutes(depart, fromZone, arrive, toZone);
    return { fromStopId, toStopId, mode, minutes, depart, arrive, costMinor: costs[i] };
  });
}

const moment = (date: string | null, time: string | null): LocalMoment | null =>
  date === null || time === null ? null : { date, time };

/** Changes only what was sent. Asks before it takes the place of times or a cost that are hidden, because their stops were moved. */
export function updateLeg(userId: string, tripId: string, input: LegChanges): Promise<TripView> {
  const { version, confirm, fromStopId, toStopId, mode, depart, arrive, costMinor } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    const route = await findStops(tx, tripId);
    const from = route.findIndex(({ id }) => id === fromStopId);
    if (from < 0 || route[from + 1]?.id !== toStopId) badInput([{ path: 'toStopId', code: 'not_next' }]);

    const pair = and(eq(tripLegs.fromStopId, fromStopId), eq(tripLegs.toStopId, toStopId));
    const [existing] = await tx.select().from(tripLegs).where(pair);
    const values = {
      ...(mode && { mode }),
      ...(depart !== undefined && { departDate: depart?.date ?? null, departTime: depart?.time ?? null }),
      ...(arrive !== undefined && { arriveDate: arrive?.date ?? null, arriveTime: arrive?.time ?? null }),
      ...(costMinor !== undefined && { costMinor, costCurrency: costMinor === null ? null : trip.currency }),
    };
    if (existing) {
      if (Object.keys(values).length > 0) await tx.update(tripLegs).set(values).where(pair);
    } else {
      // Left over from before the stops were moved.
      const count = await deleteLegs(tx, or(eq(tripLegs.fromStopId, fromStopId), eq(tripLegs.toStopId, toStopId)));
      if (count > 0) requireConfirm(confirm, { kind: 'dropLegs', count });
      await insertLegs(tx, [{ mode: mode ?? (await suggestedMode(tx, fromStopId, toStopId)), ...values, tripId, fromStopId, toStopId }]);
    }
    if (depart || arrive) await requireOrder(tx, tripId, fromStopId);
  });
}

async function suggestedMode(tx: Tx, fromStopId: string, toStopId: string) {
  const places = await tx
    .select({ lat: cities.lat, lng: cities.lng })
    .from(stops)
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .where(inArray(stops.id, [fromStopId, toStopId]));
  return suggestMode(Math.round(distanceKm(places[0], places[1])));
}

/** Refuses an arrival before the departure. Without both time zones nobody can tell. */
async function requireOrder(tx: Tx, tripId: string, fromStopId: string): Promise<void> {
  const leg = (await findLegs(tx, tripId)).find((each) => each.fromStopId === fromStopId)!;
  if (!leg.depart || !leg.arrive || leg.minutes !== null) return;
  const zones = await tx
    .select({ timeZone: cities.timeZone })
    .from(stops)
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .where(inArray(stops.id, [leg.fromStopId, leg.toStopId]));
  if (zones.every(({ timeZone }) => timeZone !== null)) badInput([{ path: 'arrive.date', code: 'before_departure' }]);
}

export async function insertLegs(tx: Tx, legs: (typeof tripLegs.$inferInsert)[]): Promise<void> {
  if (legs.length > 0) await tx.insert(tripLegs).values(legs);
}

/** How many legs to and from a stop have times or a cost. */
export function countEnteredLegs(tx: Tx, stopId: string): Promise<number> {
  const touches = or(eq(tripLegs.fromStopId, stopId), eq(tripLegs.toStopId, stopId));
  return tx.$count(tripLegs, and(touches, wasEntered, areNeighbours));
}

/** Deletes the legs whose stops are no longer neighbours. Returns how many had times or a cost. */
export function dropBrokenLegs(tx: Tx, tripId: string): Promise<number> {
  return deleteLegs(tx, and(eq(tripLegs.tripId, tripId), sql`not ${areNeighbours}`));
}

/** Returns how many had times or a cost. */
async function deleteLegs(tx: Tx, which: SQL | undefined): Promise<number> {
  const deleted = await tx.delete(tripLegs).where(which).returning({ entered: sql<boolean>`${wasEntered}` });
  return deleted.filter(({ entered }) => entered).length;
}

/** The known costs of travel of these trips, for lists that only need totals. */
export async function findLegCosts(tx: Tx, tripIds: string[]) {
  const rows = await tx
    .select({ tripId: tripLegs.tripId, ...costFields })
    .from(tripLegs)
    .innerJoin(trips, eq(trips.id, tripLegs.tripId))
    .where(and(inArray(tripLegs.tripId, tripIds), isNotNull(tripLegs.costMinor), areNeighbours));
  const costs = await inTripCurrency(tx, rows);
  return rows.map(({ tripId }, i) => ({ tripId, category: 'transport' as const, date: null, amountMinor: costs[i]! }));
}

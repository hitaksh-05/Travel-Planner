import { and, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { distanceKm, realMinutes, suggestMode, type LegView, type LocalMoment } from '@/lib/domain/travel';
import type { TripView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { cities, stops, tripLegs } from '../db/schema';
import { badInput } from '../http';
import { mutateTrip } from './mutate';
import { findStops } from './queries';
import type { LegChanges } from './schemas';

/** Whether the second stop of a leg still comes right after the first. */
export const areNeighbours = sql<boolean>`exists (
  select from ${stops} a join ${stops} b on b.trip_id = a.trip_id and b.position = a.position + 1
  where a.id = ${tripLegs.fromStopId} and b.id = ${tripLegs.toStopId})`;

/** It has times or a cost, which only the traveller knows. */
const wasEntered = or(isNotNull(tripLegs.departDate), isNotNull(tripLegs.arriveDate), isNotNull(tripLegs.costMinor));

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
      costMinor: tripLegs.costMinor,
      fromZone: cities.timeZone,
      toZone: toCities.timeZone,
    })
    .from(tripLegs)
    .innerJoin(stops, eq(stops.id, tripLegs.fromStopId))
    .innerJoin(cities, eq(cities.id, stops.cityId))
    .innerJoin(toStops, eq(toStops.id, tripLegs.toStopId))
    .innerJoin(toCities, eq(toCities.id, toStops.cityId))
    .where(and(eq(tripLegs.tripId, tripId), areNeighbours));
  return rows.map(({ fromStopId, toStopId, mode, costMinor, fromZone, toZone, ...row }) => {
    const depart = moment(row.departDate, row.departTime);
    const arrive = moment(row.arriveDate, row.arriveTime);
    const minutes = depart && arrive && realMinutes(depart, fromZone, arrive, toZone);
    return { fromStopId, toStopId, mode, minutes, depart, arrive, costMinor };
  });
}

const moment = (date: string | null, time: string | null): LocalMoment | null =>
  date === null || time === null ? null : { date, time };

/** Changes only what was sent. */
export function updateLeg(userId: string, tripId: string, input: LegChanges): Promise<TripView> {
  const { version, fromStopId, toStopId, mode, depart, arrive, costMinor } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    const route = await findStops(tx, tripId);
    const from = route.findIndex(({ id }) => id === fromStopId);
    if (from < 0 || route[from + 1]?.id !== toStopId) badInput([{ path: 'toStopId', code: 'not_next' }]);

    const pair = and(eq(tripLegs.fromStopId, fromStopId), eq(tripLegs.toStopId, toStopId));
    const [existing] = await tx.select().from(tripLegs).where(pair);
    const values = {
      ...(mode && { mode }),
      ...(depart !== undefined && { departDate: depart?.date ?? null, departTime: depart?.time ?? null }),
      ...(arrive !== undefined && { arriveDate: arrive?.date ?? null, arriveTime: arrive?.time ?? null }),
      ...(costMinor !== undefined && { costMinor }),
    };
    if (existing) {
      if (Object.keys(values).length > 0) await tx.update(tripLegs).set(values).where(pair);
    } else {
      // Left over from before the stops were moved.
      await tx.delete(tripLegs).where(or(eq(tripLegs.fromStopId, fromStopId), eq(tripLegs.toStopId, toStopId)));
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
export async function dropBrokenLegs(tx: Tx, tripId: string): Promise<number> {
  const dropped = await tx
    .delete(tripLegs)
    .where(and(eq(tripLegs.tripId, tripId), sql`not ${areNeighbours}`))
    .returning({ entered: sql<boolean>`${wasEntered}` });
  return dropped.filter(({ entered }) => entered).length;
}

/** The known costs of travel of each trip together, for lists that only need totals. */
export function sumLegs(tx: Tx, tripIds: string[]) {
  return tx
    .select({
      tripId: tripLegs.tripId,
      category: sql<'transport'>`'transport'`,
      date: sql<null>`null`,
      amountMinor: sql`sum(${tripLegs.costMinor})`.mapWith(Number),
    })
    .from(tripLegs)
    .where(and(inArray(tripLegs.tripId, tripIds), isNotNull(tripLegs.costMinor), areNeighbours))
    .groupBy(tripLegs.tripId);
}

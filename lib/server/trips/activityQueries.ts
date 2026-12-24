import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { activities, plannedActivities, stops } from '../db/schema';

const planned = plannedActivities;

/** One day of a stop, or its unscheduled activities. */
const onDay = (stopId: string, dayOffset: number | null) =>
  and(eq(planned.stopId, stopId), dayOffset === null ? isNull(planned.dayOffset) : eq(planned.dayOffset, dayOffset));

export async function countActivities(tx: Tx, stopId: string): Promise<number> {
  return tx.$count(planned, eq(planned.stopId, stopId));
}

/** What a plan copies from the catalogue, if the city has this activity. */
export async function findCatalogueActivity(tx: Tx, cityId: string, key: string) {
  const [row] = await tx
    .select({
      activityId: activities.id,
      name: activities.name,
      category: activities.category,
      imageUrl: activities.imageUrl,
      durationMin: activities.durationMin,
      costInr: activities.costInr,
    })
    .from(activities)
    .where(and(eq(activities.cityId, cityId), eq(activities.key, key)))
    // Places are deleted now and then to make room, but not between this and the plan.
    .for('key share');
  return row;
}

/** An activity of this trip, with the nights of its stop. */
export async function findPlannedActivity(tx: Tx, tripId: string, id: string) {
  const [row] = await tx
    .select({
      id: planned.id,
      stopId: planned.stopId,
      activityId: planned.activityId,
      dayOffset: planned.dayOffset,
      startTime: planned.startTime,
      nights: stops.nights,
    })
    .from(planned)
    .innerJoin(stops, eq(stops.id, planned.stopId))
    .where(and(eq(stops.tripId, tripId), eq(planned.id, id)));
  return row;
}

/** The position after everything on that day. */
export async function nextPosition(tx: Tx, stopId: string, dayOffset: number | null): Promise<number> {
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${planned.position}), -1) + 1` })
    .from(planned)
    .where(onDay(stopId, dayOffset));
  return row.next;
}

/** The activities whose order is the traveller's: the untimed ones of a day, or all without a day. */
export async function findOrderedIds(tx: Tx, stopId: string, dayOffset: number | null): Promise<string[]> {
  const rows = await tx
    .select({ id: planned.id })
    .from(planned)
    .where(and(onDay(stopId, dayOffset), or(isNull(planned.dayOffset), isNull(planned.startTime))))
    .orderBy(asc(planned.position), asc(planned.id));
  return rows.map(({ id }) => id);
}

/** PostgreSQL takes 65,535 values in one statement, and a full trip has 10,000 activities. */
const ROWS_PER_INSERT = 1_000;

export async function insertPlannedActivities(tx: Tx, values: (typeof planned.$inferInsert)[]): Promise<void> {
  for (let i = 0; i < values.length; i += ROWS_PER_INSERT) {
    await tx.insert(planned).values(values.slice(i, i + ROWS_PER_INSERT));
  }
}

export async function updatePlannedActivity(
  tx: Tx,
  id: string,
  values: Partial<typeof planned.$inferInsert>,
): Promise<void> {
  await tx.update(planned).set(values).where(eq(planned.id, id));
}

export async function deletePlannedActivity(tx: Tx, id: string): Promise<void> {
  await tx.delete(planned).where(eq(planned.id, id));
}

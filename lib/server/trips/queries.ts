import { and, asc, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import type { StopNights } from '@/lib/domain/itinerary';
import type { TripRole } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { cities, plannedActivities, stops, tripMembers, trips } from '../db/schema';

/** A trip's row, and the role of the person asking. */
export type TripRow = typeof trips.$inferSelect & { role: TripRole };

/** The trip, if the person is a member. `lock` keeps other changes to both out until the transaction ends. */
export async function findTrip(tx: Tx, userId: string, tripId: string, lock = false): Promise<TripRow | undefined> {
  const query = tx
    .select({ ...getTableColumns(trips), role: tripMembers.role })
    .from(trips)
    .innerJoin(tripMembers, and(eq(tripMembers.tripId, trips.id), eq(tripMembers.userId, userId)))
    .where(eq(trips.id, tripId));
  const [row] = await (lock ? query.for('update') : query);
  return row;
}

/**
 * Adds a trip with its owner, or finds the one this person already made with
 * the same token. If that one is being made right now, this waits for it.
 */
export async function insertTrip(
  tx: Tx,
  values: typeof trips.$inferInsert,
): Promise<{ id: string; isNew: boolean }> {
  const [added] = await tx
    .insert(trips)
    .values(values)
    .onConflictDoNothing({ target: [trips.createdBy, trips.clientToken] })
    .returning({ id: trips.id });
  if (added) {
    await tx.insert(tripMembers).values({ tripId: added.id, userId: values.createdBy, role: 'owner' });
    return { id: added.id, isNew: true };
  }
  return { id: (await findTripByToken(tx, values.createdBy, values.clientToken))!, isNew: false };
}

/** The id of the trip this person already made with the token. */
export async function findTripByToken(tx: Tx, userId: string, clientToken: string): Promise<string | undefined> {
  const [row] = await tx
    .select({ id: trips.id })
    .from(trips)
    .where(and(eq(trips.createdBy, userId), eq(trips.clientToken, clientToken)));
  return row?.id;
}

export async function updateTripRow(tx: Tx, id: string, values: Partial<typeof trips.$inferInsert>): Promise<void> {
  await tx.update(trips).set(values).where(eq(trips.id, id));
}

export async function deleteTripRow(tx: Tx, id: string): Promise<void> {
  await tx.delete(trips).where(eq(trips.id, id));
}

/** City ids by key. Unknown keys are left out. */
export async function findCityIds(tx: Tx, keys: string[]): Promise<Map<string, string>> {
  const rows = await tx.select({ key: cities.key, id: cities.id }).from(cities).where(inArray(cities.key, keys));
  return new Map(rows.map(({ key, id }) => [key, id]));
}

export type StopRow = StopNights & { cityId: string };

/** In route order. */
export async function findStops(tx: Tx, tripId: string): Promise<StopRow[]> {
  return tx
    .select({ id: stops.id, nights: stops.nights, cityId: stops.cityId })
    .from(stops)
    .where(eq(stops.tripId, tripId))
    .orderBy(asc(stops.position));
}

export async function insertStops(
  tx: Tx,
  tripId: string,
  added: { cityId: string; nights: number }[],
  firstPosition = 0,
): Promise<void> {
  if (added.length === 0) return;
  await tx.insert(stops).values(added.map((stop, i) => ({ ...stop, tripId, position: firstPosition + i })));
}

export async function deleteStop(tx: Tx, id: string): Promise<void> {
  await tx.delete(stops).where(eq(stops.id, id));
}

/** Numbers these stops or activities in this order. */
export async function setOrder(tx: Tx, table: typeof stops | typeof plannedActivities, ids: string[]): Promise<void> {
  await tx.execute(sql`
    update ${table} set position = wanted.place - 1
    from unnest(${sql.param(ids)}::uuid[]) with ordinality as wanted (id, place)
    where ${table.id} = wanted.id`);
}

/**
 * Changes nights. Activities on days a stop no longer has go to the end of its
 * unscheduled list, in the order they had. Returns how many.
 */
export async function setStopNights(tx: Tx, changed: StopNights[]): Promise<number> {
  const ids = sql`${sql.param(changed.map(({ id }) => id))}::uuid[]`;
  await tx.execute(sql`
    update ${stops} set nights = wanted.nights
    from unnest(${ids}, ${sql.param(changed.map(({ nights }) => nights))}::int[]) as wanted (id, nights)
    where ${stops.id} = wanted.id`);
  const { rowCount } = await tx.execute(sql`
    with lost as (
      select a.id,
        row_number() over (partition by a.stop_id order by a.day_offset, a.start_time, a.position, a.id) as place,
        (select coalesce(max(position), -1) from ${plannedActivities} where stop_id = a.stop_id and day_offset is null)
          as last_position
      from ${plannedActivities} a join ${stops} s on s.id = a.stop_id
      where s.id = any(${ids}) and a.day_offset > s.nights
    )
    update ${plannedActivities} set day_offset = null, position = lost.last_position + lost.place
    from lost where ${plannedActivities.id} = lost.id`);
  return rowCount ?? 0;
}

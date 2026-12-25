import { createHash } from 'node:crypto';
import { and, asc, eq, inArray, isNull, lt, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, type Tx } from '../db/client';
import { activities, cityPlaceFetches, dailyCredits, plannedActivities } from '../db/schema';
import type { FoundPlace } from './geoapify';

const fetches = cityPlaceFetches;

const KEEP_DAYS = 90;
/** A server that has taken this long has stopped. */
const LOST_AFTER_SEC = 60;
const RETRY_AFTER_SEC = 5 * 60;
/** When only some of the lists came. */
const COMPLETE_AFTER_SEC = 60 * 60;

const ago = (seconds: number) => sql`now() - make_interval(secs => ${seconds})`;
const isFresh = sql<boolean>`coalesce(${fetches.fetchedAt} > ${ago(KEEP_DAYS * 24 * 60 * 60)}, false)`;
const isWaiting = sql<boolean>`coalesce(${fetches.retryAt} > now(), false)`;

/** `waiting`: the last try failed a short while ago. */
export async function findFetch(cityId: string): Promise<{ fresh: boolean; waiting: boolean; everFetched: boolean }> {
  const [row] = await getDb()
    .select({ fresh: isFresh, waiting: isWaiting, everFetched: sql<boolean>`${fetches.fetchedAt} is not null` })
    .from(fetches)
    .where(eq(fetches.cityId, cityId));
  return row ?? { fresh: false, waiting: false, everFetched: false };
}

/** True for the one caller that should fetch now. It must call `endFetch` or `savePlaces` afterwards. */
export async function startFetch(cityId: string): Promise<boolean> {
  const rows = await getDb()
    .insert(fetches)
    .values({ cityId, startedAt: sql`now()` })
    .onConflictDoUpdate({
      target: fetches.cityId,
      set: { startedAt: sql`now()` },
      setWhere: and(
        or(isNull(fetches.startedAt), lt(fetches.startedAt, ago(LOST_AFTER_SEC))),
        sql`not ${isFresh}`,
        sql`not ${isWaiting}`,
      ),
    })
    .returning({ cityId: fetches.cityId });
  return rows.length > 0;
}

/** For a fetch that brought nothing. After a failure, nobody tries again for a few minutes. */
export async function endFetch(cityId: string, failed: boolean): Promise<void> {
  await getDb()
    .update(fetches)
    .set({ startedAt: null, retryAt: failed ? sql`now() + make_interval(secs => ${RETRY_AFTER_SEC})` : null })
    .where(eq(fetches.cityId, cityId));
}

/** False, without spending any, if that would take today over `max`. */
export async function spendCredits(credits: number, max: number): Promise<boolean> {
  const rows = await getDb()
    .insert(dailyCredits)
    .values({ day: sql`(now() at time zone 'utc')::date`, credits })
    .onConflictDoUpdate({
      target: dailyCredits.day,
      set: { credits: sql`${dailyCredits.credits} + ${credits}` },
      setWhere: sql`${dailyCredits.credits} + ${credits} <= ${max}`,
    })
    .returning({ day: dailyCredits.day });
  return rows.length > 0;
}

/** Short, because it is used in addresses, and the same each time. */
const placeKey = (cityKey: string, placeId: string) =>
  `place-${createHash('sha256').update(`${cityKey} ${placeId}`).digest('base64url').slice(0, 24)}`;

const noTripHasIt = sql`not exists (select from ${plannedActivities} where ${plannedActivities.activityId} = ${activities.id})`;

/** Deletes those of these places that no trip has. */
async function deleteUnused(tx: Tx, which: SQL | undefined): Promise<void> {
  // Locked first, so that nobody can plan one between the check and the deletion.
  const locked = await tx
    .select({ id: activities.id })
    .from(activities)
    .where(and(eq(activities.source, 'geoapify'), which, noTripHasIt))
    .orderBy(asc(activities.id))
    .for('update', { skipLocked: true });
  const ids = locked.map(({ id }) => id);
  for (let i = 0; i < ids.length; i += 1_000) {
    await tx.delete(activities).where(and(inArray(activities.id, ids.slice(i, i + 1_000)), noTripHasIt));
  }
}

/**
 * Makes sure that `needed` more places can be saved without there being more than
 * `most` in all cities together. If need be, it deletes the places of the cities
 * that were fetched first, which are then looked up again when someone opens them.
 * Places that a trip has stay, and so does all of the city `cityId`. False, without
 * deleting any, if that is not enough.
 */
export async function makeRoom(cityId: string, { needed, most }: { needed: number; most: number }): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    // One at a time, or two would delete the same places and both count them.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('places:make-room'))`);
    const total = await tx.$count(activities, eq(activities.source, 'geoapify'));
    let over = total + needed - most;
    if (over <= 0) return true;
    const spare = await tx
      .select({ cityId: activities.cityId, count: sql<number>`count(*)::int` })
      .from(activities)
      .leftJoin(fetches, eq(fetches.cityId, activities.cityId))
      .where(and(eq(activities.source, 'geoapify'), ne(activities.cityId, cityId), noTripHasIt))
      .groupBy(activities.cityId, fetches.fetchedAt)
      .orderBy(sql`${fetches.fetchedAt} asc nulls first`, asc(activities.cityId));
    const chosen: string[] = [];
    for (const { cityId: id, count } of spare) {
      if (over <= 0) break;
      chosen.push(id);
      over -= count;
    }
    if (over > 0) return false;
    await deleteUnused(tx, inArray(activities.cityId, chosen));
    await tx.update(fetches).set({ fetchedAt: null, retryAt: null }).where(inArray(fetches.cityId, chosen));
    return true;
  });
}

/**
 * Replaces the places of a city. What travellers planned is a copy, so it stays
 * as it is. A place that is gone from the list is only deleted if no trip has it,
 * so that those keep its position and credit. If the list is not `complete`,
 * nothing is deleted, and it counts as old, to be fetched again in an hour.
 */
export async function savePlaces(city: { id: string; key: string }, found: FoundPlace[], complete: boolean): Promise<void> {
  await getDb().transaction(async (tx) => {
    // The app's own come with a price and a picture, so they are not listed twice.
    const own = await tx
      .select({ name: activities.name })
      .from(activities)
      .where(and(eq(activities.cityId, city.id), isNull(activities.source)));
    const taken = new Set(own.map(({ name }) => name.toLowerCase()));
    const rows = found
      .filter(({ name }) => !taken.has(name.toLowerCase()))
      .map((place) => ({ ...place, key: placeKey(city.key, place.placeId), cityId: city.id, source: 'geoapify' as const }));
    if (rows.length > 0) {
      await tx
        .insert(activities)
        .values(rows)
        .onConflictDoUpdate({
          target: [activities.cityId, activities.placeId],
          set: {
            name: sql`excluded.name`,
            category: sql`excluded.category`,
            description: sql`excluded.description`,
            durationMin: sql`excluded.duration_min`,
            lat: sql`excluded.lat`,
            lng: sql`excluded.lng`,
            openingHours: sql`excluded.opening_hours`,
            wikidataId: sql`excluded.wikidata_id`,
          },
        });
      if (complete) {
        await deleteUnused(tx, and(eq(activities.cityId, city.id), notInArray(activities.placeId, rows.map(({ placeId }) => placeId))));
      }
    }
    await tx
      .update(fetches)
      .set({
        startedAt: null,
        ...(complete
          ? { retryAt: null, fetchedAt: sql`now()` }
          : { retryAt: sql`now() + make_interval(secs => ${COMPLETE_AFTER_SEC})`, fetchedAt: ago(KEEP_DAYS * 24 * 60 * 60) }),
      })
      .where(eq(fetches.cityId, city.id));
  });
}

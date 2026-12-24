import { createHash } from 'node:crypto';
import { and, eq, isNull, lt, notInArray, or, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { activities, cityPlaceFetches, dailyCredits, plannedActivities } from '../db/schema';
import type { FoundPlace } from './geoapify';

const fetches = cityPlaceFetches;

const KEEP_DAYS = 90;
/** A server that has taken this long has stopped. */
const LOST_AFTER_SEC = 60;
const RETRY_AFTER_SEC = 5 * 60;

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

/**
 * Replaces the places of a city. What travellers planned is a copy, so it stays
 * as it is. A place that is gone from the list is only deleted if no trip has it,
 * so that those keep its position.
 */
export async function savePlaces(city: { id: string; key: string }, found: FoundPlace[]): Promise<void> {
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
      await tx.delete(activities).where(
        and(
          eq(activities.cityId, city.id),
          eq(activities.source, 'geoapify'),
          notInArray(activities.placeId, rows.map(({ placeId }) => placeId)),
          sql`not exists (select from ${plannedActivities} where ${plannedActivities.activityId} = ${activities.id})`,
        ),
      );
    }
    await tx
      .update(fetches)
      .set({ startedAt: null, retryAt: null, fetchedAt: sql`now()` })
      .where(eq(fetches.cityId, city.id));
  });
}

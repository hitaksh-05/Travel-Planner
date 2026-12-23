import { getTableColumns, sql, type SQL } from 'drizzle-orm';
import { toSnakeCase } from 'drizzle-orm/casing';
import type { PgTable } from 'drizzle-orm/pg-core';
import { ACTIVITIES } from '@/lib/data/activities';
import { CITIES } from '@/lib/data/cities';
import { READY_MADE_TRIPS } from '@/lib/data/readyMade';
import type { Db } from '../db/client';
import { activities, cities, itineraries, itineraryDays } from '../db/schema';

/** For an upsert: every column except those named takes the new row's value. */
function newValues(table: PgTable, except: string[]): Record<string, SQL> {
  const names = Object.keys(getTableColumns(table)).filter((name) => !except.includes(name));
  return Object.fromEntries(names.map((name) => [name, sql`excluded.${sql.identifier(toSnakeCase(name))}`]));
}

/**
 * Adds the catalogue in `lib/data`, or updates it by key. Ids stay the same and
 * nothing is deleted, so it is safe to repeat in production.
 */
export async function loadCatalogue(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const cityRows = await tx
      .insert(cities)
      .values(CITIES)
      .onConflictDoUpdate({ target: cities.key, set: newValues(cities, ['id', 'key']) })
      .returning({ id: cities.id, key: cities.key });
    const cityId = idLookup(cityRows);

    await tx
      .insert(activities)
      .values(ACTIVITIES.map(({ cityKey, ...activity }) => ({ ...activity, cityId: cityId(cityKey) })))
      .onConflictDoUpdate({ target: activities.key, set: newValues(activities, ['id', 'key']) });

    const itineraryRows = await tx
      .insert(itineraries)
      .values(READY_MADE_TRIPS)
      .onConflictDoUpdate({ target: itineraries.key, set: newValues(itineraries, ['id', 'key']) })
      .returning({ id: itineraries.id, key: itineraries.key });
    const itineraryId = idLookup(itineraryRows);

    const days = READY_MADE_TRIPS.flatMap((trip) =>
      trip.days.map(({ cityKey, ...day }, i) => ({
        ...day,
        itineraryId: itineraryId(trip.key),
        dayNumber: i + 1,
        cityId: cityId(cityKey),
      })),
    );
    await tx
      .insert(itineraryDays)
      .values(days)
      .onConflictDoUpdate({
        target: [itineraryDays.itineraryId, itineraryDays.dayNumber],
        set: newValues(itineraryDays, ['itineraryId', 'dayNumber']),
      });
  });
}

function idLookup(rows: { id: string; key: string }[]): (key: string) => string {
  const ids = new Map(rows.map((row) => [row.key, row.id]));
  return (key) => {
    const id = ids.get(key);
    if (!id) throw new Error(`The catalogue uses an unknown key: ${key}`);
    return id;
  };
}

import { getTableColumns, isNull, sql, type SQL } from 'drizzle-orm';
import { toSnakeCase } from 'drizzle-orm/casing';
import type { PgTable } from 'drizzle-orm/pg-core';
import { ACTIVITIES } from '@/lib/data/activities';
import { CITIES } from '@/lib/data/cities';
import { READY_MADE_TRIPS } from '@/lib/data/readyMade';
import type { Db, Tx } from '../db/client';
import { activities, catalogueDeletions, cities, itineraries, itineraryDays } from '../db/schema';

/** For an upsert: every column except those named takes the new row's value. */
function newValues(table: PgTable, except: string[]): Record<string, SQL> {
  const names = Object.keys(getTableColumns(table)).filter((name) => !except.includes(name));
  return Object.fromEntries(names.map((name) => [name, sql`excluded.${sql.identifier(toSnakeCase(name))}`]));
}

/** Columns that a load does not change. */
const KEPT = ['id', 'key', 'adminEditedAt'];
/** Those of a city that `loadTowns` or the database itself fills in. */
const TOWN_COLUMNS = ['geonameId', 'admin', 'search'];

/** For a city that is a town too, the town's values count. */
const unlessTown = {
  timeZone: sql`case when ${cities.geonameId} is null then excluded.time_zone else ${cities.timeZone} end`,
  population: sql`case when ${cities.geonameId} is null then excluded.population else ${cities.population} end`,
};
/** A picture that was found for a city stays until the catalogue has one of its own. */
const imageValues = {
  imageUrl: sql`coalesce(excluded.image_url, ${cities.imageUrl})`,
  imageCredit: sql`case when excluded.image_url is null then ${cities.imageCredit} end`,
  imageLicence: sql`case when excluded.image_url is null then ${cities.imageLicence} end`,
  imageCheckedAt: sql`${cities.imageCheckedAt}`,
};
/** The new other names, then those that `loadTowns` added. */
const allAliases = sql`excluded.aliases || array(
  select old.name from unnest(${cities.aliases}) with ordinality as old (name, place)
  where old.name <> all (excluded.aliases) order by old.place)`;

/**
 * Adds the catalogue in `lib/data`, or updates it by key. Ids stay the same and
 * nothing is deleted, so it is safe to repeat in production. What admins have
 * made, edited or deleted stays that way.
 */
export async function loadCatalogue(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await holdDeletions(tx);
    const deletions = await tx.select().from(catalogueDeletions);
    const deleted = (kind: string) => new Set(deletions.filter((row) => row.kind === kind).map(({ key }) => key));
    const deletedCities = deleted('city');
    const deletedItineraries = deleted('itinerary');

    // Admins may have deleted everything of a kind, and an insert needs at least one row.
    const cityRows = CITIES.filter(({ key }) => !deletedCities.has(key));
    if (cityRows.length > 0) {
      await tx.insert(cities).values(cityRows).onConflictDoUpdate({
        target: cities.key,
        set: { ...newValues(cities, [...KEPT, ...TOWN_COLUMNS]), aliases: allAliases, ...unlessTown, ...imageValues },
        setWhere: isNull(cities.adminEditedAt),
      });
    }
    // Those that admins edited are not returned by the statement above.
    const cityId = idLookup(await tx.select({ id: cities.id, key: cities.key }).from(cities));

    const activityRows = ACTIVITIES.filter(({ cityKey }) => !deletedCities.has(cityKey)).map(
      ({ cityKey, ...activity }) => ({ ...activity, cityId: cityId(cityKey) }),
    );
    if (activityRows.length > 0) {
      await tx
        .insert(activities)
        .values(activityRows)
        .onConflictDoUpdate({ target: activities.key, set: newValues(activities, ['id', 'key']) });
    }

    const trips = READY_MADE_TRIPS.filter(
      ({ key, days }) => !deletedItineraries.has(key) && !days.some(({ cityKey }) => deletedCities.has(cityKey)),
    );
    if (trips.length === 0) return;
    const loaded = await tx
      .insert(itineraries)
      .values(trips)
      .onConflictDoUpdate({
        target: itineraries.key,
        set: newValues(itineraries, KEPT),
        setWhere: isNull(itineraries.adminEditedAt),
      })
      .returning({ id: itineraries.id, key: itineraries.key });

    const itineraryIds = new Map(loaded.map(({ id, key }) => [key, id]));
    const days = trips.flatMap((trip) => {
      const itineraryId = itineraryIds.get(trip.key);
      if (!itineraryId) return []; // edited by an admin, and so are its days
      return trip.days.map(({ cityKey, ...day }, i) => ({
        ...day,
        itineraryId,
        dayNumber: i + 1,
        cityId: cityId(cityKey),
      }));
    });
    if (days.length === 0) return;
    await tx
      .insert(itineraryDays)
      .values(days)
      .onConflictDoUpdate({
        target: [itineraryDays.itineraryId, itineraryDays.dayNumber],
        set: newValues(itineraryDays, ['itineraryId', 'dayNumber']),
      });
  });
}

/** Makes admin deletions, which add a row to this table first, and other loads wait until the transaction ends. */
export async function holdDeletions(tx: Tx): Promise<void> {
  await tx.execute(sql`lock table ${catalogueDeletions} in share row exclusive mode`);
}

function idLookup(rows: { id: string; key: string }[]): (key: string) => string {
  const ids = new Map(rows.map((row) => [row.key, row.id]));
  return (key) => {
    const id = ids.get(key);
    if (!id) throw new Error(`The catalogue uses an unknown key: ${key}`);
    return id;
  };
}

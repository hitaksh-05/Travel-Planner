import { asc, countDistinct, eq, sql } from 'drizzle-orm';
import type { AdminCity, Page } from '@/lib/domain/types';
import { cityBaseFields, citySearch } from '../catalogue/queries';
import { getDb } from '../db/client';
import { isStillUsed, isUniqueViolation } from '../db/errors';
import { catalogueDeletions, cities, itineraryDays, stops } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { loadPage } from './paging';
import type { CityChanges, NewCity } from './schemas';

const adminCityFields = { ...cityBaseFields, aliases: cities.aliases };

const PAGE_SIZE = 50;

export function listCities({ page = 1, q }: { page?: number; q?: string }): Promise<Page<AdminCity>> {
  const db = getDb();
  const search = citySearch(q);
  return loadPage(
    page,
    () => db.$count(cities, search?.found),
    ({ limit, offset }) =>
      db
        .select(adminCityFields)
        .from(cities)
        .where(search?.found)
        .orderBy(...(search?.order ?? [asc(cities.name), asc(cities.key)]))
        .limit(limit)
        .offset(offset),
    PAGE_SIZE,
  );
}

/** Its key may be that of a deleted city. The deletion stays on record, so the catalogue load leaves the new one alone. */
export async function createCity(input: NewCity): Promise<AdminCity> {
  try {
    const [city] = await getDb()
      .insert(cities)
      .values({ ...input, adminEditedAt: sql`now()` })
      .returning(adminCityFields);
    return city;
  } catch (error) {
    if (isUniqueViolation(error)) badInput([{ path: 'key', code: 'taken' }]);
    throw error;
  }
}

/** The credit belongs to the picture that was there. */
function creditFor(imageUrl: string | null) {
  const same = sql`${cities.imageUrl} is not distinct from ${imageUrl}`;
  return {
    imageCredit: sql`case when ${same} then ${cities.imageCredit} end`,
    imageLicence: sql`case when ${same} then ${cities.imageLicence} end`,
  };
}

/** Changes only what was sent. From then on the catalogue load leaves the city alone. */
export async function updateCity(key: string, changes: CityChanges): Promise<AdminCity> {
  const db = getDb();
  const isIt = eq(cities.key, key);
  const [city] =
    Object.keys(changes).length === 0
      ? await db.select(adminCityFields).from(cities).where(isIt)
      : await db
          .update(cities)
          .set({ ...changes, ...(changes.imageUrl !== undefined && creditFor(changes.imageUrl)), adminEditedAt: sql`now()` })
          .where(isIt)
          .returning(adminCityFields);
  if (!city) throw new AppError('NOT_FOUND');
  return city;
}

/** Refused while any trip or ready-made trip visits it; the database itself makes sure of that. */
export async function deleteCity(key: string): Promise<void> {
  try {
    await getDb().transaction(async (tx) => {
      // First, because the catalogue load locks this table: they take turns.
      await tx.insert(catalogueDeletions).values({ kind: 'city', key }).onConflictDoNothing();
      const deleted = await tx.delete(cities).where(eq(cities.key, key)).returning({ id: cities.id });
      if (deleted.length === 0) throw new AppError('NOT_FOUND');
    });
  } catch (error) {
    throw isStillUsed(error) ? new AppError('IN_USE', await countUses(key)) : error;
  }
}

async function countUses(key: string): Promise<{ trips: number; itineraries: number }> {
  const db = getDb();
  const [[inTrips], [inItineraries]] = await Promise.all([
    db
      .select({ count: countDistinct(stops.tripId) })
      .from(stops)
      .innerJoin(cities, eq(cities.id, stops.cityId))
      .where(eq(cities.key, key)),
    db
      .select({ count: countDistinct(itineraryDays.itineraryId) })
      .from(itineraryDays)
      .innerJoin(cities, eq(cities.id, itineraryDays.cityId))
      .where(eq(cities.key, key)),
  ]);
  return { trips: inTrips.count, itineraries: inItineraries.count };
}

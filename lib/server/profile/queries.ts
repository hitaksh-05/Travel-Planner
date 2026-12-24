import { and, asc, desc, eq } from 'drizzle-orm';
import type { City, Me } from '@/lib/domain/types';
import { cityFields } from '../catalogue/queries';
import { getDb } from '../db/client';
import { cities, itineraries, savedCities, savedItineraries, users } from '../db/schema';

export async function findMe(id: string): Promise<Me | undefined> {
  const db = getDb();
  const [[user], savedCityRows, savedItineraryRows] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailConfirmed: users.emailVerified,
        currency: users.currency,
        role: users.role,
        photoUrl: users.image,
      })
      .from(users)
      .where(eq(users.id, id)),
    db
      .select({ key: cities.key })
      .from(savedCities)
      .innerJoin(cities, eq(cities.id, savedCities.cityId))
      .where(eq(savedCities.userId, id))
      .orderBy(asc(cities.key)),
    db
      .select({ key: itineraries.key })
      .from(savedItineraries)
      .innerJoin(itineraries, eq(itineraries.id, savedItineraries.itineraryId))
      .where(and(eq(savedItineraries.userId, id), eq(itineraries.published, true)))
      .orderBy(asc(itineraries.key)),
  ]);
  if (!user) return undefined;
  return {
    ...user,
    savedCityKeys: savedCityRows.map((row) => row.key),
    savedItineraryKeys: savedItineraryRows.map((row) => row.key),
  };
}

export async function findSavedCities(userId: string): Promise<City[]> {
  return getDb()
    .select(cityFields)
    .from(savedCities)
    .innerJoin(cities, eq(cities.id, savedCities.cityId))
    .where(eq(savedCities.userId, userId))
    .orderBy(desc(cities.popularity), asc(cities.name), asc(cities.key));
}

export async function updateUser(
  id: string,
  changes: { name?: string; image?: string | null; currency?: string },
): Promise<void> {
  await getDb().update(users).set(changes).where(eq(users.id, id));
}

/** A city that can be saved. */
export async function findCityId(key: string): Promise<string | undefined> {
  const [row] = await getDb().select({ id: cities.id }).from(cities).where(eq(cities.key, key));
  return row?.id;
}

/** A published itinerary, which can be saved. */
export async function findItineraryId(key: string): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ id: itineraries.id })
    .from(itineraries)
    .where(and(eq(itineraries.key, key), eq(itineraries.published, true)));
  return row?.id;
}

export async function setCitySaved(userId: string, cityId: string, saved: boolean): Promise<void> {
  if (saved) await getDb().insert(savedCities).values({ userId, cityId }).onConflictDoNothing();
  else await getDb().delete(savedCities).where(and(eq(savedCities.userId, userId), eq(savedCities.cityId, cityId)));
}

export async function setItinerarySaved(userId: string, itineraryId: string, saved: boolean): Promise<void> {
  if (saved) {
    await getDb().insert(savedItineraries).values({ userId, itineraryId }).onConflictDoNothing();
  } else {
    await getDb()
      .delete(savedItineraries)
      .where(and(eq(savedItineraries.userId, userId), eq(savedItineraries.itineraryId, itineraryId)));
  }
}

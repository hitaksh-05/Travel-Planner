import { count, eq, sql } from 'drizzle-orm';
import type { AdminOverview } from '@/lib/domain/types';
import { getDb } from '../db/client';
import { cities, itineraries, savedCities, savedItineraries, trips, users } from '../db/schema';

/** Counts only: an admin sees nothing of what is in a private trip. */
export async function getOverview(): Promise<AdminOverview> {
  const db = getDb();
  const isPerson = eq(users.isSystem, false);
  const countIf = (condition: ReturnType<typeof eq>) => sql`count(*) filter (where ${condition})`.mapWith(Number);
  const [[people], [tripCounts], cityCount, itineraryCount, savedCityCount, savedItineraryCount] = await Promise.all([
    db
      .select({
        users: count(),
        confirmedUsers: countIf(eq(users.emailVerified, true)),
        admins: countIf(eq(users.role, 'admin')),
      })
      .from(users)
      .where(isPerson),
    db
      .select({ trips: count(), sharedTrips: countIf(eq(trips.isPublic, true)) })
      .from(trips)
      .innerJoin(users, eq(users.id, trips.createdBy))
      .where(isPerson),
    db.$count(cities),
    db.$count(itineraries),
    db.$count(savedCities),
    db.$count(savedItineraries),
  ]);
  return {
    ...people,
    ...tripCounts,
    cities: cityCount,
    itineraries: itineraryCount,
    savedCities: savedCityCount,
    savedItineraries: savedItineraryCount,
  };
}

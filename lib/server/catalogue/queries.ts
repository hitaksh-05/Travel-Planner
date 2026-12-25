import { and, asc, desc, eq, lte, or, sql } from 'drizzle-orm';
import type { Activity, ActivityCategory, City, CostLevel } from '@/lib/domain/types';
import { getDb } from '../db/client';
import { activities, cities } from '../db/schema';
import { contains } from '../db/search';

/** The columns of a `CitySummary`. */
export const citySummaryFields = {
  key: cities.key,
  name: cities.name,
  countryName: cities.countryName,
  countryCode: cities.countryCode,
  lat: cities.lat,
  lng: cities.lng,
  imageUrl: cities.imageUrl,
};

/** The columns of a `City`. */
export const cityFields = {
  ...citySummaryFields,
  region: cities.region,
  description: cities.description,
  costLevel: cities.costLevel,
  dailyCostInr: cities.dailyCostInr,
  popularity: cities.popularity,
};

const activityFields = {
  key: activities.key,
  name: activities.name,
  category: activities.category,
  description: activities.description,
  imageUrl: activities.imageUrl,
  costInr: activities.costInr,
  durationMin: activities.durationMin,
};

export async function findCities(filter: { q?: string; region?: string; costLevel?: CostLevel }): Promise<City[]> {
  const { q, region, costLevel } = filter;
  const names = [cities.name, cities.countryName, cities.region, sql`array_to_string(${cities.aliases}, ' ')`];
  return getDb()
    .select(cityFields)
    .from(cities)
    .where(
      and(
        q ? or(...names.map((name) => contains(name, q))) : undefined,
        // Istanbul's region is "Europe/Asia" and belongs to both.
        region ? sql`${region} = any(string_to_array(${cities.region}, '/'))` : undefined,
        costLevel ? eq(cities.costLevel, costLevel) : undefined,
      ),
    )
    .orderBy(desc(cities.popularity), asc(cities.name))
    // A later version adds many towns to this table. Should this version run against them
    // during an upgrade or after a rollback, it must not send them all.
    .limit(100);
}

export async function findCity(key: string): Promise<{ id: string; city: City } | undefined> {
  const [row] = await getDb()
    .select({ id: cities.id, city: cityFields })
    .from(cities)
    .where(eq(cities.key, key));
  return row;
}

export async function findActivities(
  cityId: string,
  filter: { category?: ActivityCategory; maxInr?: number; q?: string },
): Promise<Activity[]> {
  const { category, maxInr, q } = filter;
  return getDb()
    .select(activityFields)
    .from(activities)
    .where(
      and(
        eq(activities.cityId, cityId),
        category ? eq(activities.category, category) : undefined,
        maxInr === undefined ? undefined : lte(activities.costInr, maxInr),
        q ? or(contains(activities.name, q), contains(activities.description, q)) : undefined,
      ),
    )
    .orderBy(asc(activities.name));
}

import { and, asc, desc, eq, lte, or, sql, type SQL } from 'drizzle-orm';
import { cityLimit, searchWords } from '@/lib/domain/citySearch';
import type { Activity, ActivityCategory, City, CostLevel } from '@/lib/domain/types';
import { getDb } from '../db/client';
import { activities, cities } from '../db/schema';
import { contains, nameSearch } from '../db/search';

const creditOf = ({ imageCredit, imageLicence }: typeof cities | typeof activities) =>
  sql<string | null>`${imageCredit} || ', ' || ${imageLicence}`;

const cityPlainFields = {
  key: cities.key,
  name: cities.name,
  countryName: cities.countryName,
  countryCode: cities.countryCode,
  admin: cities.admin,
  lat: cities.lat,
  lng: cities.lng,
  imageUrl: cities.imageUrl,
};

/** The columns of a `CitySummary`. */
export const citySummaryFields = { ...cityPlainFields, imageCredit: creditOf(cities) };

/** The columns that a `City` and an `AdminCity` share. */
export const cityBaseFields = {
  ...cityPlainFields,
  region: cities.region,
  description: cities.description,
  costLevel: cities.costLevel,
  dailyCostInr: cities.dailyCostInr,
  popularity: cities.popularity,
};

/** The columns of a `City`. */
export const cityFields = {
  ...cityBaseFields,
  imageCredit: creditOf(cities),
  // Only the keys of towns from the big list end with their number.
  costFromCountry: sql<boolean>`${cities.adminEditedAt} is null and coalesce(${cities.key} like '%-' || ${cities.geonameId}, false)`,
};

const activityFields = {
  key: activities.key,
  name: activities.name,
  category: activities.category,
  description: activities.description,
  imageUrl: activities.imageUrl,
  imageCredit: creditOf(activities),
  costInr: activities.costInr,
  durationMin: activities.durationMin,
  source: activities.source,
  lat: activities.lat,
  lng: activities.lng,
  openingHours: activities.openingHours,
};

/** The order of the index `cities_by_popularity`: keep them the same, or every visit sorts all towns. */
export const POPULAR_FIRST = [desc(cities.popularity), desc(cities.population), asc(cities.name), asc(cities.key)];

/** Undefined for a text too short to search with. */
export function citySearch(q: string | undefined): { found: SQL; order: SQL[] } | undefined {
  const words = searchWords(q);
  if (words.length === 0) return undefined;
  const { found, rank } = nameSearch(cities.search, words);
  return { found, order: [rank, desc(cities.population), desc(cities.popularity), asc(cities.name), asc(cities.key)] };
}

/** With a search text the best matches, else the most popular cities and then the largest. */
export async function findCities(filter: {
  q?: string;
  region?: string;
  costLevel?: CostLevel;
  limit?: number;
}): Promise<City[]> {
  const { q, region, costLevel } = filter;
  const search = citySearch(q);
  return getDb()
    .select(cityFields)
    .from(cities)
    .where(
      and(
        search?.found,
        // Istanbul's region is "Europe/Asia" and belongs to both.
        region ? sql`${region} = any(string_to_array(${cities.region}, '/'))` : undefined,
        costLevel ? eq(cities.costLevel, costLevel) : undefined,
      ),
    )
    .orderBy(...(search?.order ?? POPULAR_FIRST))
    .limit(filter.limit ?? cityLimit(q));
}

export async function findCity(key: string): Promise<{ id: string; city: City } | undefined> {
  const [row] = await getDb()
    .select({ id: cities.id, city: cityFields })
    .from(cities)
    .where(eq(cities.key, key));
  return row;
}

/** Those of the app itself first. */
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
    .orderBy(sql`${activities.source} is not null`, asc(activities.name), asc(activities.key));
}

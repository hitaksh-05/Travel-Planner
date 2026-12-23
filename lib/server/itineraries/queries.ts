import { and, asc, desc, eq, exists, inArray, or, sql } from 'drizzle-orm';
import type { ItineraryDay } from '@/lib/domain/types';
import { citySummaryFields } from '../catalogue/queries';
import { getDb } from '../db/client';
import { cities, itineraries, itineraryDays } from '../db/schema';
import { contains } from '../db/search';
import type { ItinerarySearch } from './schemas';

const itineraryFields = {
  id: itineraries.id,
  key: itineraries.key,
  title: itineraries.title,
  description: itineraries.description,
  country: itineraries.country,
  region: itineraries.region,
  coverUrl: itineraries.coverUrl,
  travelStyles: itineraries.travelStyles,
  bestTime: itineraries.bestTime,
  budgetCategory: itineraries.budgetCategory,
  guidePriceInr: itineraries.guidePriceInr,
  featured: itineraries.featured,
};

/** Whether one of its cities is called something like this. */
function visits(text: string) {
  const names = [cities.name, sql`array_to_string(${cities.aliases}, ' ')`];
  return exists(
    getDb()
      .select({ one: sql`1` })
      .from(itineraryDays)
      .innerJoin(cities, eq(cities.id, itineraryDays.cityId))
      .where(and(eq(itineraryDays.itineraryId, itineraries.id), or(...names.map((name) => contains(name, text))))),
  );
}

/** Published ones, featured first. */
export async function findItineraries({ q, region, style }: Omit<ItinerarySearch, 'maxDays'>) {
  const texts = [
    itineraries.title,
    itineraries.description,
    itineraries.country,
    itineraries.region,
    sql`array_to_string(${itineraries.travelStyles}, ' ')`,
  ];
  return getDb()
    .select(itineraryFields)
    .from(itineraries)
    .where(
      and(
        eq(itineraries.published, true),
        q ? or(...texts.map((text) => contains(text, q)), visits(q)) : undefined,
        region ? eq(itineraries.region, region) : undefined,
        style ? sql`${style} = any(${itineraries.travelStyles})` : undefined,
      ),
    )
    .orderBy(desc(itineraries.featured), asc(itineraries.title));
}

export async function findItinerary(key: string) {
  const [row] = await getDb()
    .select({ ...itineraryFields, costBreakdown: itineraries.costBreakdown })
    .from(itineraries)
    .where(and(eq(itineraries.key, key), eq(itineraries.published, true)));
  return row;
}

/** The days of these itineraries, each in order. */
export async function findDays(itineraryIds: string[]): Promise<(ItineraryDay & { itineraryId: string })[]> {
  return getDb()
    .select({
      itineraryId: itineraryDays.itineraryId,
      dayNumber: itineraryDays.dayNumber,
      city: citySummaryFields,
      title: itineraryDays.title,
      description: itineraryDays.description,
      activities: itineraryDays.activities,
      costInr: itineraryDays.costInr,
      foodInr: itineraryDays.foodInr,
      transportInr: itineraryDays.transportInr,
      note: itineraryDays.note,
    })
    .from(itineraryDays)
    .innerJoin(cities, eq(cities.id, itineraryDays.cityId))
    .where(inArray(itineraryDays.itineraryId, itineraryIds))
    .orderBy(asc(itineraryDays.dayNumber));
}

import { eq, sql } from 'drizzle-orm';
import { busFare, reachKm, type Candidate, type Journey, estimate, terrain } from '@/lib/domain/fair';
import { DAILY_PART, MIN_KM } from '@/lib/domain/fairRates';
import { citySummaryFields } from '../catalogue/queries';
import { getDb, type Tx } from '../db/client';
import { cities, groupPlans } from '../db/schema';

/** The trip's search, with its starting town. It holds nothing about a member. */
export async function findPlan(tx: Tx, tripId: string) {
  const [row] = await tx
    .select({ plan: groupPlans, start: citySummaryFields, costLevel: cities.costLevel })
    .from(groupPlans)
    .leftJoin(cities, eq(cities.id, groupPlans.startCityId))
    .where(eq(groupPlans.tripId, tripId));
  return row;
}

/** The side, in degrees, of the squares of which only the best known town is looked at. */
const SQUARE = 0.4;
/** Of each distance. */
const KEPT_PER_RING = 40;
const KM_PER_DEGREE = 111;

interface Search {
  start: { lat: number; lng: number; countryCode: string; admin: string };
  level: Journey['level'];
  days: number;
  ceilingInr: number;
}

export type Town = Candidate & { name: string; countryCode: string; countryName: string; admin: string; abroad: boolean };

type Row = Omit<Town, 'lowInr' | 'highInr' | 'abroad'> & { dailyInr: number };

/**
 * Towns that fit the ceiling, anywhere within reach. One query over all towns:
 * in each small square the best known, and of those the best of each distance.
 */
export async function findTowns({ start, level, days, ceilingInr }: Search): Promise<Town[]> {
  // Hill fares are dearer, so the plain one of the start reaches at least as far as any town needs.
  const reach = reachKm(ceilingInr, days, level, busFare(start, { countryCode: start.countryCode, admin: '' }));
  if (reach < MIN_KM) return [];
  const { lat, lng } = start;
  const up = reach / KM_PER_DEGREE;
  // A degree of longitude is shortest at the edge nearest to a pole.
  const across = up / Math.max(0.01, Math.cos((Math.min(89, Math.abs(lat) + up) * Math.PI) / 180));
  const [west, east] = [lng - across, lng + across];
  const longitudes =
    across >= 180
      ? sql`true`
      : west < -180
        ? sql`(lng >= ${west + 360}::float8 or lng <= ${east}::float8)`
        : east > 180
          ? sql`(lng >= ${west}::float8 or lng <= ${east - 360}::float8)`
          : sql`lng between ${west}::float8 and ${east}::float8`;
  // Written into the query: PostgreSQL must see that both are the same.
  const square = sql.raw(String(SQUARE));
  const maxDaily = Math.floor(ceilingInr / (days * DAILY_PART.high));
  const { rows } = await getDb().execute(sql`
    with near as (
      select key, name, country_code, country_name, admin, lat, lng, popularity, population, daily_cost_inr,
        2 * 6371 * asin(least(1, sqrt(
          power(sin(radians(lat - ${lat}::float8) / 2), 2)
          + cos(radians(${lat}::float8)) * cos(radians(lat)) * power(sin(radians(lng - ${lng}::float8) / 2), 2)
        ))) as km
      from app.cities
      where lat between ${lat - up}::float8 and ${lat + up}::float8 and ${longitudes} and daily_cost_inr <= ${maxDaily}::int
    ), squares as (
      select distinct on (floor(lat / ${square}), floor(lng / ${square})) *
      from near where km between ${MIN_KM}::float8 and ${reach}::float8
      order by floor(lat / ${square}), floor(lng / ${square}), popularity desc, population desc, key
    ), ringed as (
      select *, least(3, floor(4 * sqrt(km / ${reach}::float8)))::int as ring from squares
    ), placed as (
      select *, row_number() over (partition by ring order by popularity desc, population desc, key) as place from ringed
    )
    select key, name, country_code as "countryCode", country_name as "countryName", admin, lat, lng, popularity,
      population, daily_cost_inr as "dailyInr", km, ring
    from placed where place <= ${KEPT_PER_RING}::int`);
  return (rows as unknown as Row[]).flatMap(({ dailyInr, ...town }) => {
    const abroad = town.countryCode !== start.countryCode;
    const range = estimate({ km: town.km, days, dailyInr, level, abroad, ...terrain(start, town), bus: busFare(start, town) });
    return range.highInr <= ceilingInr ? [{ ...town, ...range, abroad }] : [];
  });
}

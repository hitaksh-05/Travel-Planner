import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { AdminItinerary, AdminItineraryDay, Page } from '@/lib/domain/types';
import { requireCityIds } from '../catalogue/cityIds';
import { getDb, type Tx } from '../db/client';
import { isUniqueViolation } from '../db/errors';
import { activities, catalogueDeletions, cities, itineraries, itineraryDays } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { stopsFromDays } from '../itineraries/stopsFromDays';
import { MAX_ACTIVITIES, MAX_STOPS } from '../trips/schemas';
import { loadPage } from './paging';
import type { ItineraryChanges, NewItinerary } from './schemas';

type Queries = Pick<Tx, 'select'>;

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
  costBreakdown: itineraries.costBreakdown,
  featured: itineraries.featured,
  published: itineraries.published,
};

/** Unpublished ones too. */
export function listItineraries(page = 1): Promise<Page<AdminItinerary>> {
  const db = getDb();
  return loadPage(
    page,
    () => db.$count(itineraries),
    async ({ limit, offset }) =>
      withDays(
        db,
        await db
          .select(itineraryFields)
          .from(itineraries)
          .orderBy(asc(itineraries.title), asc(itineraries.key))
          .limit(limit)
          .offset(offset),
      ),
  );
}

export async function createItinerary({ days, ...details }: NewItinerary): Promise<AdminItinerary> {
  try {
    return await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(itineraries)
        .values({ ...details, adminEditedAt: sql`now()` })
        .returning(itineraryFields);
      await insertDays(tx, row.id, days);
      return (await withDays(tx, [row]))[0];
    });
  } catch (error) {
    if (isUniqueViolation(error)) badInput([{ path: 'key', code: 'taken' }]);
    throw error;
  }
}

/** Changes only what was sent. From then on the catalogue load leaves the ready-made trip alone. */
export function updateItinerary(key: string, { days, ...details }: ItineraryChanges): Promise<AdminItinerary> {
  return getDb().transaction(async (tx) => {
    const isIt = eq(itineraries.key, key);
    const isChanged = days !== undefined || Object.keys(details).length > 0;
    // The row is locked before its days change, so that simultaneous edits and the catalogue load wait.
    const [row] = isChanged
      ? await tx
          .update(itineraries)
          .set({ ...details, adminEditedAt: sql`now()` })
          .where(isIt)
          .returning(itineraryFields)
      : await tx.select(itineraryFields).from(itineraries).where(isIt);
    if (!row) throw new AppError('NOT_FOUND');
    if (days) {
      await tx.delete(itineraryDays).where(eq(itineraryDays.itineraryId, row.id));
      await insertDays(tx, row.id, days);
    }
    return (await withDays(tx, [row]))[0];
  });
}

/** People's own trips made from it stay. */
export async function deleteItinerary(key: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    // First, because the catalogue load locks this table: they take turns.
    await tx.insert(catalogueDeletions).values({ kind: 'itinerary', key }).onConflictDoNothing();
    const deleted = await tx.delete(itineraries).where(eq(itineraries.key, key)).returning({ id: itineraries.id });
    if (deleted.length === 0) throw new AppError('NOT_FOUND');
  });
}

async function withDays(
  db: Queries,
  rows: (Omit<AdminItinerary, 'days'> & { id: string })[],
): Promise<AdminItinerary[]> {
  const days = await db
    .select({
      itineraryId: itineraryDays.itineraryId,
      day: {
        cityKey: cities.key,
        title: itineraryDays.title,
        description: itineraryDays.description,
        activities: itineraryDays.activities,
        costInr: itineraryDays.costInr,
        foodInr: itineraryDays.foodInr,
        transportInr: itineraryDays.transportInr,
        note: itineraryDays.note,
      },
    })
    .from(itineraryDays)
    .innerJoin(cities, eq(cities.id, itineraryDays.cityId))
    .where(inArray(itineraryDays.itineraryId, rows.map(({ id }) => id)))
    .orderBy(asc(itineraryDays.dayNumber));
  const daysOf = Map.groupBy(days, ({ itineraryId }) => itineraryId);
  return rows.map(({ id, ...row }) => ({ ...row, days: (daysOf.get(id) ?? []).map(({ day }) => day) }));
}

/** Numbers the days in the order given. Refuses what could not become a trip. */
async function insertDays(tx: Tx, itineraryId: string, days: AdminItineraryDay[]): Promise<void> {
  const route = stopsFromDays(days);
  if (route.length > MAX_STOPS) throw new AppError('LIMIT_REACHED', { max: MAX_STOPS });
  for (const stop of route) {
    const count = stop.days.reduce((sum, i) => sum + days[i].activities.length, 0);
    if (count > MAX_ACTIVITIES) throw new AppError('LIMIT_REACHED', { max: MAX_ACTIVITIES });
  }
  const cityIds = await requireCityIds(tx, 'days', days);
  await requireOwnActivities(tx, days);
  await tx.insert(itineraryDays).values(
    days.map((day, i) => ({
      itineraryId,
      dayNumber: i + 1,
      cityId: cityIds[i],
      title: day.title,
      description: day.description,
      activities: day.activities,
      costInr: day.costInr,
      foodInr: day.foodInr,
      transportInr: day.transportInr,
      note: day.note,
    })),
  );
}

/** Activities are names only, and may be new. One that the catalogue has must be in the city of its day. */
async function requireOwnActivities(tx: Tx, days: AdminItineraryDay[]): Promise<void> {
  const names = [...new Set(days.flatMap((day) => day.activities))];
  const known = await tx
    .select({ name: activities.name, cityKey: cities.key })
    .from(activities)
    .innerJoin(cities, eq(cities.id, activities.cityId))
    .where(inArray(activities.name, names));
  const citiesOf = Map.groupBy(known, ({ name }) => name);
  const misplaced = days.flatMap(({ cityKey, activities: planned }, i) =>
    planned.flatMap((name, j) => {
      const places = citiesOf.get(name);
      const isHere = !places || places.some((place) => place.cityKey === cityKey);
      return isHere ? [] : [{ path: `days.${i}.activities.${j}`, code: 'other_city' }];
    }),
  );
  if (misplaced.length > 0) badInput(misplaced);
}

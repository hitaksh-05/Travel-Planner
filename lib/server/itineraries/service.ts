import { addDays } from '@/lib/domain/dates';
import type { ItineraryDay, ItineraryDetail, ItinerarySummary, TripView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { AppError } from '../errors';
import { insertPlannedActivities } from '../trips/activityQueries';
import { findStops } from '../trips/queries';
import { MAX_ACTIVITIES } from '../trips/schemas';
import { createTrip, findCreatedTrip } from '../trips/service';
import { findDays, findItineraries, findItinerary } from './queries';
import type { ItinerarySearch, ItineraryUse } from './schemas';
import { stopsFromDays, type DaysStop } from './stopsFromDays';

type Row = Awaited<ReturnType<typeof findItineraries>>[number];

/** One without days has nothing to show or use, so it counts as not there. */
export async function listItineraries({ maxDays, ...search }: ItinerarySearch): Promise<ItinerarySummary[]> {
  const rows = await findItineraries(search);
  const days = await findDays(rows.map(({ id }) => id));
  const daysOf = Map.groupBy(days, ({ itineraryId }) => itineraryId);
  return rows.flatMap((row) => {
    const own = daysOf.get(row.id);
    if (!own || (maxDays !== undefined && own.length > maxDays)) return [];
    return [summarize(row, own)];
  });
}

export async function getItinerary(key: string): Promise<ItineraryDetail> {
  const { row, days } = await requireItinerary(key);
  const { costBreakdown, ...rest } = row;
  return { ...summarize(rest, days), costBreakdown, days: days.map(toDay) };
}

/** A new trip with every city, night and activity of the ready-made one. */
export async function createFromItinerary(
  user: { id: string; currency: string },
  key: string,
  { startDate, clientToken }: ItineraryUse,
): Promise<TripView> {
  const existing = await findCreatedTrip(user.id, clientToken);
  if (existing) return existing;
  const { row, days } = await requireItinerary(key);
  const route = stopsFromDays(days.map(({ city }) => ({ cityKey: city.key })));
  const trip = {
    title: row.title,
    coverUrl: row.coverUrl,
    startDate,
    endDate: addDays(startDate, days.length - 1),
    stops: route.map(({ cityKey, nights }) => ({ cityKey, nights })),
    clientToken,
  };
  return createTrip(user, trip, (tx, tripId) => addActivities(tx, tripId, route, days));
}

/** Puts each day's activities on that day of its stop, without a time or a cost. */
async function addActivities(tx: Tx, tripId: string, route: DaysStop[], days: ItineraryDay[]): Promise<void> {
  const stops = await findStops(tx, tripId);
  const planned = route.flatMap((stop, i) => {
    const own = stop.days.flatMap((day, dayOffset) => days[day].activities.map((name) => ({ name, dayOffset })));
    if (own.length > MAX_ACTIVITIES) throw new AppError('LIMIT_REACHED', { max: MAX_ACTIVITIES });
    return own.map((activity, position) => ({ ...activity, position, stopId: stops[i].id }));
  });
  await insertPlannedActivities(tx, planned);
}

async function requireItinerary(key: string) {
  const row = await findItinerary(key);
  const days = row ? await findDays([row.id]) : [];
  if (!row || days.length === 0) throw new AppError('NOT_FOUND');
  return { row, days };
}

/** Leaves out what else its row has. */
function toDay(row: ItineraryDay): ItineraryDay {
  const { dayNumber, city, title, description, activities, costInr, foodInr, transportInr, note } = row;
  return { dayNumber, city, title, description, activities, costInr, foodInr, transportInr, note };
}

function summarize(row: Row, days: ItineraryDay[]): ItinerarySummary {
  const route = stopsFromDays(days.map(({ city }) => ({ cityKey: city.key })));
  const { key, title, description, country, region, coverUrl, travelStyles, bestTime } = row;
  return {
    key,
    title,
    description,
    country,
    region,
    coverUrl,
    travelStyles,
    bestTime,
    budgetCategory: row.budgetCategory,
    guidePriceInr: row.guidePriceInr,
    featured: row.featured,
    dayCount: days.length,
    activityCount: days.reduce((sum, day) => sum + day.activities.length, 0),
    cities: route.map((stop) => days[stop.days[0]].city),
  };
}

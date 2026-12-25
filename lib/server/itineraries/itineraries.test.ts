import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as useRoute } from '@/app/api/v1/itineraries/[key]/use/route';
import { GET as getItinerary } from '@/app/api/v1/itineraries/[key]/route';
import { GET as getItineraries } from '@/app/api/v1/itineraries/route';
import { READY_MADE_TRIPS } from '@/lib/data/readyMade';
import { addDays } from '@/lib/domain/dates';
import type { ItinerarySummary, TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { cities, itineraries, itineraryDays, plannedActivities, stops, tripMembers, trips } from '../db/schema';
import { callRoute, testDb } from '../testing';
import { addUsers } from '../trips/testTrips';
import { stopsFromDays } from './stopsFromDays';

let db: Db;
let reset: () => Promise<void>;
let user: string;
let other: string;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [user, other] = await addUsers(db);
});

const START = '2027-12-28';
const copy = (key: string, body: object = {}, as: string | undefined = user) =>
  callRoute(useRoute, { user: as, params: { key }, body: { startDate: START, clientToken: randomUUID(), ...body } });
const detail = (key: string) => callRoute(getItinerary, { params: { key } });
const list = async (query: Record<string, string> = {}): Promise<string[]> => {
  const { status, json } = await callRoute(getItineraries, { query });
  expect(status).toBe(200);
  return (json as ItinerarySummary[]).map(({ key }) => key);
};
const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const nothingMade = async () => {
  for (const table of [trips, tripMembers, stops, plannedActivities]) expect(await db.$count(table)).toBe(0);
};

describe('stops from days', () => {
  const days = (...keys: string[]) => keys.map((cityKey) => ({ cityKey }));

  it('merges consecutive days, keeps a return visit apart, and gives the last stop one night fewer', () => {
    expect(stopsFromDays(days('a', 'a', 'b', 'a'))).toEqual([
      { cityKey: 'a', nights: 2, days: [0, 1] },
      { cityKey: 'b', nights: 1, days: [2] },
      { cityKey: 'a', nights: 0, days: [3] },
    ]);
  });

  it('handles one day and no days', () => {
    expect(stopsFromDays(days('a'))).toEqual([{ cityKey: 'a', nights: 0, days: [0] }]);
    expect(stopsFromDays([])).toEqual([]);
  });
});

describe('using a ready-made trip', () => {
  it('has all 12 to use', () => {
    expect(READY_MADE_TRIPS).toHaveLength(12);
  });

  it.each(READY_MADE_TRIPS)('defect 3: $key puts every day and activity on its date', async (source) => {
    const { status, json } = await copy(source.key);
    expect(status).toBe(200);
    const trip = json as TripView;
    const nights = source.days.length - 1;
    expect(trip).toMatchObject({ startDate: START, endDate: addDays(START, nights), unplannedNights: 0 });
    expect(trip.stops.reduce((sum, stop) => sum + stop.nights, 0)).toBe(nights);

    const planned = trip.stops.flatMap((stop) =>
      stop.activities.map((activity) => ({
        date: addDays(stop.arrival, activity.dayOffset!),
        cityKey: stop.city.key,
        name: activity.name,
        startTime: activity.startTime,
        costMinor: activity.costMinor,
      })),
    );
    expect(planned).toEqual(
      source.days.flatMap((day, i) =>
        day.activities.map((name) => ({
          date: addDays(START, i),
          cityKey: day.cityKey,
          name,
          startTime: null,
          costMinor: null,
        })),
      ),
    );
  });

  it('makes Italy Classics a trip through Rome, Florence and Venice', async () => {
    const { json } = await copy('italy-classics');
    expect((json as TripView).stops.map(({ city, nights }) => [city.key, nights])).toEqual([
      ['rome', 3],
      ['florence', 2],
      ['venice', 2],
    ]);
  });

  it('is the person’s own trip, named after the ready-made one, in their currency', async () => {
    const source = READY_MADE_TRIPS.find(({ key }) => key === 'italy-classics')!;
    const { json } = await copy(source.key, {}, other);
    expect(json).toMatchObject({
      title: source.title,
      coverUrl: source.coverUrl,
      note: '',
      travellers: 1,
      currency: 'USD',
      targetMinor: null,
      role: 'owner',
      version: 1,
      isPublic: false,
    });
  });

  it('review focus 1: the same clientToken gives one trip, also when sent at the same moment', async () => {
    const clientToken = randomUUID();
    const send = () => copy('italy-classics', { clientToken });
    const replies = await Promise.all([send(), send(), send()]);
    for (const { status, json } of [...replies, await send()]) {
      expect(status).toBe(200);
      expect(json).toEqual(replies[0].json);
    }
    expect(await db.$count(trips)).toBe(1);
    expect(await db.$count(plannedActivities)).toBe(8);
  });

  it('answers a resend with the trip even after the ready-made one was unpublished', async () => {
    const clientToken = randomUUID();
    const first = await copy('italy-classics', { clientToken });
    await db.update(itineraries).set({ published: false }).where(eq(itineraries.key, 'italy-classics'));
    const again = await copy('italy-classics', { clientToken });
    expect(again.status).toBe(200);
    expect(again.json).toEqual(first.json);
    // The token is only this person's.
    expect(errorOf(await copy('italy-classics', { clientToken }, other))).toEqual([404, 'NOT_FOUND']);
    expect(await db.$count(trips)).toBe(1);
  });

  it('puts the days of a city visited twice on two stops', async () => {
    const [{ id }] = await db
      .insert(itineraries)
      .values({ ...READY_MADE_TRIPS[0], key: 'there-and-back', title: 'There and back' })
      .returning();
    const cityIds = new Map((await db.select().from(cities)).map((city) => [city.key, city.id]));
    await db.insert(itineraryDays).values(
      ['rome', 'florence', 'rome'].map((key, i) => ({
        itineraryId: id,
        dayNumber: i + 1,
        cityId: cityIds.get(key)!,
        title: `Day ${i + 1}`,
        description: '',
        activities: [`Morning ${i + 1}`, `Evening ${i + 1}`],
      })),
    );
    const { status, json } = await copy('there-and-back');
    expect(status).toBe(200);
    const planned = (json as TripView).stops.map(({ city, arrival, departure, activities }) => ({
      city: city.key,
      arrival,
      departure,
      activities: activities.map(({ name, dayOffset }) => `${addDays(arrival, dayOffset!)} ${name}`),
    }));
    expect(planned).toEqual([
      {
        city: 'rome',
        arrival: '2027-12-28',
        departure: '2027-12-29',
        activities: ['2027-12-28 Morning 1', '2027-12-28 Evening 1'],
      },
      {
        city: 'florence',
        arrival: '2027-12-29',
        departure: '2027-12-30',
        activities: ['2027-12-29 Morning 2', '2027-12-29 Evening 2'],
      },
      {
        city: 'rome',
        arrival: '2027-12-30',
        departure: '2027-12-30',
        activities: ['2027-12-30 Morning 3', '2027-12-30 Evening 3'],
      },
    ]);
  });

  it('refuses a start date from which the trip would pass the last date a trip can have', async () => {
    const late = await copy('italy-classics', { startDate: '2199-12-30' });
    expect(errorOf(late)).toEqual([400, 'BAD_INPUT']);
    expect(late.json.error.details.issues).toEqual([{ path: 'startDate', code: 'too_late' }]);
    await nothingMade();
    expect((await copy('italy-classics', { startDate: '2199-12-24' })).json.endDate).toBe('2199-12-31');
  });

  it('leaves no trip when saving the last stop fails', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Italy's last day, in Venice: the database refuses it after the trip, its stops and Rome are in.
    await db.execute(
      sql`alter table app.planned_activities add constraint test_refuse check (name <> 'Rialto breakfast')`,
    );
    const clientToken = randomUUID();
    try {
      expect(errorOf(await copy('italy-classics', { clientToken }))).toEqual([500, 'INTERNAL']);
      await nothingMade();
      expect(errors).toHaveBeenCalledOnce();
      expect(errors.mock.calls[0][0]).toContain('test_refuse');
    } finally {
      await db.execute(sql`alter table app.planned_activities drop constraint test_refuse`);
      errors.mockRestore();
    }
    expect((await copy('italy-classics', { clientToken })).status).toBe(200);
  });

  it('needs a login', async () => {
    const reply = await callRoute(useRoute, {
      params: { key: 'italy-classics' },
      body: { startDate: START, clientToken: randomUUID() },
    });
    expect(errorOf(reply)).toEqual([401, 'LOGIN_REQUIRED']);
    await nothingMade();
  });

  it.each([
    ['no start date', { startDate: undefined }],
    ['a date that does not exist', { startDate: '2027-02-29' }],
    ['no token', { clientToken: undefined }],
    ['an unknown field', { title: 'Mine' }],
  ])('refuses %s', async (_, body) => {
    expect(errorOf(await copy('italy-classics', body))).toEqual([400, 'BAD_INPUT']);
    await nothingMade();
  });

  it('knows nothing of unpublished and unknown ones', async () => {
    await db.update(itineraries).set({ published: false }).where(eq(itineraries.key, 'italy-classics'));
    for (const key of ['italy-classics', 'atlantis']) {
      expect(errorOf(await copy(key))).toEqual([404, 'NOT_FOUND']);
      expect(errorOf(await detail(key))).toEqual([404, 'NOT_FOUND']);
    }
    await nothingMade();
    const listed = await list();
    expect(listed).toHaveLength(11);
    expect(listed).not.toContain('italy-classics');
  });
});

describe('looking at ready-made trips', () => {
  const keys = (matches: (trip: (typeof READY_MADE_TRIPS)[number]) => boolean) =>
    READY_MADE_TRIPS.filter(matches)
      .sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title))
      .map(({ key }) => key);

  it('lists all of them without a login, featured first', async () => {
    expect(await list()).toEqual(keys(() => true));
  });

  it('shows one with its days, and in the list without them', async () => {
    const source = READY_MADE_TRIPS.find(({ key }) => key === 'italy-classics')!;
    const { status, json } = await detail(source.key);
    expect(status).toBe(200);
    const { days, costBreakdown, ...summary } = json;
    expect(summary).toEqual({
      key: source.key,
      title: source.title,
      description: source.description,
      country: 'Italy',
      region: 'Europe',
      coverUrl: source.coverUrl,
      travelStyles: source.travelStyles,
      bestTime: source.bestTime,
      budgetCategory: 'premium',
      guidePriceInr: source.guidePriceInr,
      featured: true,
      dayCount: 8,
      activityCount: 8,
      cities: ['rome', 'florence', 'venice'].map((key) => expect.objectContaining({ key, countryCode: 'IT' })),
    });
    expect(costBreakdown).toEqual(source.costBreakdown);
    expect(days).toEqual(
      source.days.map(({ cityKey, ...day }, i) => ({
        ...day,
        dayNumber: i + 1,
        city: expect.objectContaining({ key: cityKey }),
      })),
    );
    const listed = (await callRoute(getItineraries, {})).json as ItinerarySummary[];
    expect(listed.find(({ key }) => key === source.key)).toEqual(summary);
  });

  it('finds them by region, style and length, alone or together', async () => {
    expect(await list({ region: 'Europe' })).toEqual(keys((t) => t.region === 'Europe'));
    expect(await list({ style: 'Beach' })).toEqual(keys((t) => t.travelStyles.includes('Beach')));
    expect(await list({ maxDays: '6' })).toEqual(keys((t) => t.days.length <= 6));
    expect(await list({ region: 'Asia', style: 'Beach', maxDays: '7' })).toEqual(
      keys((t) => t.region === 'Asia' && t.travelStyles.includes('Beach') && t.days.length <= 7),
    );
    expect(await list({ region: 'Atlantis' })).toEqual([]);
  });

  it('finds them by words in the title, text, country, style or a city, ignoring case and accents', async () => {
    expect(await list({ q: 'ITÁLY' })).toEqual(['italy-classics']);
    expect(await list({ q: 'florence' })).toEqual(['italy-classics']);
    expect(await list({ q: 'backwaters' })).toEqual(['kerala-escape']);
    expect(await list({ q: 'backpacking' })).toEqual(keys((t) => t.travelStyles.includes('Backpacking')));
    expect(await list({ q: '%' })).toEqual([]);
    expect(await list({ q: '' })).toHaveLength(12);
  });

  const badQueries: Record<string, string>[] = [{ maxDays: 'six' }, { maxDays: '-1' }, { duration: '3-5' }];
  it.each(badQueries)('refuses %j', async (query) => {
    expect(errorOf(await callRoute(getItineraries, { query }))).toEqual([400, 'BAD_INPUT']);
  });
});

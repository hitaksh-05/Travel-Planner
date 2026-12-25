import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TripSummary, TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, cities, exchangeRates, plannedActivities, tripMembers, trips } from '../db/schema';
import { testDb } from '../testing';
import { mutateTrip } from './mutate';
import { addUsers, fullTrip, parisAndRome, tripApi, type TripApi } from './testTrips';

let db: Db;
let reset: () => Promise<void>;
let user: string;
let other: string;
let api: TripApi;
let otherApi: TripApi;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [user, other] = await addUsers(db);
  api = tripApi(user);
  otherApi = tripApi(other);
});

const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const issuesOf = ({ json }: { json: { error: { details: { issues: unknown } } } }) => json.error.details.issues;
const spans = (trip: TripView) => trip.stops.map((s) => [s.city.key, s.arrival, s.departure]);

/** How many statements the database gets while `work` runs, apart from the rate limit. */
async function countQueries(work: () => Promise<unknown>): Promise<number> {
  const { Client } = await import('pg');
  const query = vi.spyOn(Client.prototype, 'query');
  try {
    await work();
    return query.mock.calls.filter(([q]) => !JSON.stringify(q).includes('rate_limits')).length;
  } finally {
    query.mockRestore();
  }
}

describe('creating a trip', () => {
  it('needs only a title and dates', async () => {
    const { status, json } = await api.create({});
    expect(status).toBe(200);
    expect(json).toEqual({
      id: expect.any(String),
      title: 'Trip',
      note: '',
      coverUrl: null,
      startDate: '2027-03-01',
      endDate: '2027-03-10',
      travellers: 1,
      currency: 'INR',
      targetMinor: null,
      estimateAccommodation: true,
      estimateFood: true,
      isPublic: false,
      shareKey: null,
      version: 1,
      role: 'owner',
      memberCount: 1,
      stops: [],
      legs: [],
      expenses: [],
      unplannedNights: 9,
      budget: expect.objectContaining({ totalMinor: 0, remainingMinor: null }),
    });
    expect((await api.get(json.id)).json).toEqual(json);
  });

  it('keeps every field, and gives stops their dates and estimates', async () => {
    const { json } = await api.create({
      note: 'line 1\nline 2 ',
      coverUrl: 'https://img.example/a.jpg',
      travellers: 2,
      targetMinor: 50_000_00,
      stops: [
        { cityKey: 'paris', nights: 3 },
        { cityKey: 'paris', nights: 0 },
      ],
    });
    expect(json).toMatchObject({
      note: 'line 1\nline 2 ',
      coverUrl: 'https://img.example/a.jpg',
      travellers: 2,
      targetMinor: 50_000_00,
      unplannedNights: 6,
    });
    expect(spans(json)).toEqual([
      ['paris', '2027-03-01', '2027-03-04'],
      ['paris', '2027-03-04', '2027-03-04'],
    ]);
    const [paris] = await db.select().from(cities).where(eq(cities.key, 'paris'));
    expect(json.stops[0].city).toEqual({
      key: 'paris',
      name: 'Paris',
      admin: '',
      countryName: 'France',
      countryCode: 'FR',
      lat: paris.lat,
      lng: paris.lng,
      imageUrl: paris.imageUrl,
      imageCredit: null,
    });
    // 3 nights at 40%, 4 days of food at 30%, for 2 people, in paise.
    expect(json.budget.categories.accommodation.estimateMinor).toBe(Math.round(paris.dailyCostInr * 0.4 * 3 * 2 * 100));
    expect(json.budget.categories.food.estimateMinor).toBe(Math.round(paris.dailyCostInr * 0.3 * 4 * 2 * 100));
  });

  it('uses the chosen currency, else the person’s own, with the rate of that moment', async () => {
    const rateOf = async (id: string) => (await db.select().from(trips).where(eq(trips.id, id)))[0].inrRate;
    await db.insert(exchangeRates).values({ currency: 'JPY', rate: 1.75, date: '2027-01-01' });

    const yen = (await api.create({ currency: 'JPY', stops: [{ cityKey: 'rome', nights: 1 }] })).json;
    const [rome] = await db.select().from(cities).where(eq(cities.key, 'rome'));
    expect(yen.currency).toBe('JPY');
    expect(yen.budget.categories.accommodation.totalMinor).toBe(Math.round(rome.dailyCostInr * 0.4 * 1.75));
    expect(await rateOf(yen.id)).toBe(1.75);

    const dollars = (await otherApi.create({})).json;
    expect(dollars.currency).toBe('USD');
    expect(await rateOf(dollars.id)).toBeGreaterThan(0.005);
    expect(await rateOf(dollars.id)).toBeLessThan(0.02);
    expect((await api.create({ currency: 'XXX' })).status).toBe(400);
  });

  it('review focus 1: the same clientToken gives the same trip, also when sent at the same moment', async () => {
    const body = { clientToken: randomUUID(), stops: [{ cityKey: 'rome', nights: 2 }] };
    const replies = await Promise.all([1, 2, 3, 4].map(() => api.create(body)));
    const later = await api.create(body);
    for (const { status, json } of [...replies, later]) {
      expect(status).toBe(200);
      expect(json).toEqual(replies[0].json);
    }
    expect(await db.$count(trips)).toBe(1);

    // Someone else's token is their own.
    const theirs = await otherApi.create(body);
    expect(theirs.status).toBe(200);
    expect(theirs.json.id).not.toBe(later.json.id);
    expect((await otherApi.create(body)).json).toEqual(theirs.json);
    expect((await api.create(body)).json).toEqual(later.json);
  });

  it('review focus 2: keeps names in any script, emoji and HTML exactly', async () => {
    const title = '<b>东京 🗼 القاهرة</b>';
    const { json } = await api.create({ title, note: title });
    expect([json.title, json.note]).toEqual([title, title]);
    expect((await api.get(json.id)).json.title).toBe(title);
    expect((await api.create({ title: '🗼'.repeat(120) })).status).toBe(200);
    // Joined emoji, emoji with a variation selector, and a right-to-left name with its marks.
    for (const name of ['👨‍👩‍👧‍👦', '❤️', '\u200fرحلة العائلة\u200f', 'می‌خواهم']) {
      expect((await api.create({ title: name })).json.title).toBe(name);
    }
    expect((await api.create({ title: ' Rome\n' })).json.title).toBe('Rome');
  });

  it.each([
    ['a blank title', { title: ' \n\t ' }],
    ['a title on two lines', { title: 'Rome\nParis' }],
    ['a title with a carriage return', { title: 'Rome\rParis' }],
    ['a title with a Unicode line break', { title: 'Rome\u2028Paris' }],
    ['a title of zero-width characters', { title: '\u200b\u200d\u2060' }],
    ['a title of direction marks and spaces', { title: '\u200f \u202e' }],
    ['a title of blank letters', { title: '\u3164\u2800' }],
    ['a title of 121 characters', { title: 'x'.repeat(121) }],
    ['a note that is too long', { note: 'x'.repeat(5_001) }],
    ['defect 8: an end before the start', { endDate: '2027-02-28' }],
    ['defect 8: the date banana', { startDate: 'banana' }],
    ['a date that does not exist', { endDate: '2027-02-29' }],
    ['a year out of range', { startDate: '9999-12-30', endDate: '9999-12-31' }],
    ['366 nights', { startDate: '2027-01-01', endDate: '2028-01-02' }],
    ['no travellers', { travellers: 0 }],
    ['51 travellers', { travellers: 51 }],
    ['half a traveller', { travellers: 1.5 }],
    ['a negative target', { targetMinor: -1 }],
    ['a fractional target', { targetMinor: 1.5 }],
    ['a target over the limit', { targetMinor: 1e12 + 1 }],
    ['an http cover', { coverUrl: 'http://img.example/a.jpg' }],
    ['an unknown field', { isPublic: true }],
    ['an unknown field of a stop', { stops: [{ cityKey: 'rome', nights: 1, arrival: '2027-03-01' }] }],
    ['an unknown city', { stops: [{ cityKey: 'atlantis', nights: 1 }] }],
    ['negative nights', { stops: [{ cityKey: 'rome', nights: -1 }] }],
    ['more nights than the trip has', { stops: [{ cityKey: 'rome', nights: 5 }, { cityKey: 'paris', nights: 5 }] }],
    ['no token', { clientToken: undefined }],
    ['a bad token', { clientToken: 'abc' }],
  ])('refuses %s', async (_, body) => {
    expect(errorOf(await api.create(body))).toEqual([400, 'BAD_INPUT']);
    expect(await db.$count(trips)).toBe(0);
  });

  it('says which input is wrong', async () => {
    expect(issuesOf(await api.create({ endDate: '2027-02-28' }))).toEqual([{ path: 'endDate', code: 'before_start' }]);
    expect(issuesOf(await api.create({ endDate: '2028-03-02' }))).toEqual([{ path: 'endDate', code: 'too_long' }]);
    const stops = [{ cityKey: 'rome', nights: 1 }, { cityKey: 'atlantis', nights: 1 }];
    expect(issuesOf(await api.create({ stops }))).toEqual([{ path: 'stops.1.cityKey', code: 'unknown' }]);
  });

  it('names what is wrong with a title', async () => {
    for (const [title, code] of [
      ['Rome\nParis', 'line_break'],
      ['\u200b\u200d', 'invisible'],
      [' ', 'too_small'],
    ]) {
      expect(issuesOf(await api.create({ title }))).toEqual([{ path: 'title', code }]);
    }
  });

  it('allows 365 nights, 0 nights, and 50 stops but not 51', async () => {
    expect((await api.create({ startDate: '2027-01-01', endDate: '2028-01-01' })).json.unplannedNights).toBe(365);
    expect((await api.create({ startDate: '2020-02-29', endDate: '2020-02-29' })).json.unplannedNights).toBe(0);
    const stops = (n: number) => Array.from({ length: n }, () => ({ cityKey: 'rome', nights: 0 }));
    expect((await api.create({ stops: stops(50) })).json.stops).toHaveLength(50);
    expect(errorOf(await api.create({ stops: stops(51) }))).toEqual([409, 'LIMIT_REACHED']);
  });
});

describe('editing a trip', () => {
  const changes: Partial<TripView>[] = [
    { title: 'New name' },
    { note: '' },
    { coverUrl: null },
    { travellers: 5 },
    { targetMinor: null },
    { endDate: '2027-03-12' },
    { startDate: '2027-03-02' },
  ];
  it.each(changes)('defect 1: %j changes nothing else', async (change) => {
    const before = await fullTrip(db, api, [[0, 1, null], [2]]);
    const { status, json: after } = await api.update(before.id, { version: before.version, ...change });
    expect(status).toBe(200);
    // Everything that is worked out from the changed field.
    const expected = {
      ...before,
      ...change,
      version: before.version + 1,
      budget: after.budget,
      ...('endDate' in change && { unplannedNights: 4 }),
      ...('startDate' in change && {
        endDate: '2027-03-11',
        stops: before.stops.map((stop, i) => ({
          ...stop,
          arrival: ['2027-03-02', '2027-03-05'][i],
          departure: ['2027-03-05', '2027-03-09'][i],
        })),
      }),
    };
    expect(after).toEqual(expected);
    if ('title' in change || 'note' in change || 'coverUrl' in change) expect(after.budget).toEqual(before.budget);
    if ('travellers' in change) expect(after.budget.categories.activities.totalMinor).toBe(4 * 1_000 * 5);
    if ('targetMinor' in change) expect(after.budget).toEqual({ ...before.budget, remainingMinor: null });
    if ('startDate' in change || 'endDate' in change) {
      expect(after.budget.totalMinor).toBe(before.budget.totalMinor);
      expect(after.budget.categories).toEqual(before.budget.categories);
    }
    expect((await api.get(before.id)).json).toEqual(after);
  });

  it('refuses a start date from which the trip would pass the last date a trip can have', async () => {
    const trip = await parisAndRome(api);
    const late = await api.update(trip.id, { version: trip.version, startDate: '2199-12-23' });
    expect(late.status).toBe(400);
    expect(late.json.error.details.issues).toEqual([{ path: 'startDate', code: 'too_late' }]);
    expect((await api.get(trip.id)).json).toEqual(trip);
    const last = await api.update(trip.id, { version: trip.version, startDate: '2199-12-22' });
    expect(last.json.endDate).toBe('2199-12-31');
  });

  it('moves the whole trip with the start date', async () => {
    const trip = await parisAndRome(api);
    const { json } = await api.update(trip.id, { version: 1, startDate: '2028-02-27' });
    expect(json).toMatchObject({ startDate: '2028-02-27', endDate: '2028-03-07', unplannedNights: 2 });
    expect(spans(json)).toEqual([
      ['paris', '2028-02-27', '2028-03-01'],
      ['rome', '2028-03-01', '2028-03-05'],
    ]);
  });

  it.each([
    { endDate: '2027-02-28' },
    { endDate: 'banana' },
    { endDate: '2028-03-01' },
    { startDate: '2027-03-01', endDate: '2027-02-01' },
    { startDate: null },
    { title: ' ' },
    { title: 'x'.repeat(121) },
    { currency: 'USD' },
    { stops: [] },
    { clientToken: randomUUID() },
    { version: undefined },
  ])('refuses %j', async (change) => {
    const trip = await parisAndRome(api);
    expect(errorOf(await api.update(trip.id, { version: 1, ...change }))).toEqual([400, 'BAD_INPUT']);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('asks before shortening past planned nights, then keeps the cities and unschedules', async () => {
    const before = await fullTrip(db, api, [[2, 3, 3, null], [0, 1, 4]]);
    const change = { version: 1, endDate: '2027-03-03' };
    const asked = await api.update(before.id, change);
    expect(errorOf(asked)).toEqual([409, 'CONFIRM_REQUIRED']);
    const [paris, rome] = before.stops;
    expect(asked.json.error.details).toEqual({
      kind: 'shorten',
      stops: [
        { id: paris.id, from: 3, to: 2 },
        { id: rome.id, from: 4, to: 0 },
      ],
      unscheduled: 4,
    });
    expect((await api.get(before.id)).json).toEqual(before);

    const { status, json: after } = await api.update(before.id, { ...change, confirm: true });
    expect(status).toBe(200);
    expect(after).toMatchObject({ endDate: '2027-03-03', unplannedNights: 0, version: 2 });
    expect((after as TripView).stops.map((s) => [s.nights, s.activities.map((a) => a.dayOffset)])).toEqual([
      [2, [2, null, null, null]],
      [0, [0, null, null]],
    ]);
    // Those already in the unscheduled list stay first; the rest follow in their old order.
    expect((after as TripView).stops[0].activities.map((a) => a.name)).toEqual([
      'Paris 0', 'Paris 3', 'Paris 1', 'Paris 2',
    ]);
    // Only the day and the order changed.
    const strip = (trip: TripView) =>
      trip.stops
        .flatMap((s) => s.activities)
        .map((a) => ({ ...a, dayOffset: 0, position: 0 }))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(strip(after)).toEqual(strip(before));
    expect(after.expenses).toEqual(before.expenses);
  });

  it('shortens without asking while only unplanned nights go', async () => {
    const trip = await parisAndRome(api);
    const { status, json } = await api.update(trip.id, { version: 1, endDate: '2027-03-08' });
    expect([status, json.unplannedNights]).toEqual([200, 0]);
  });

  it('refuses an old version and sends the latest trip', async () => {
    const trip = await parisAndRome(api);
    const latest = (await api.update(trip.id, { version: 1, title: 'First' })).json;
    const late = await api.update(trip.id, { version: 1, title: 'Second' });
    expect(errorOf(late)).toEqual([409, 'STALE_VERSION']);
    expect(late.json.error.details).toEqual({ trip: latest });
    expect((await api.get(trip.id)).json).toEqual(latest);
  });

  it('lets exactly one of several simultaneous edits through', async () => {
    const { id } = await parisAndRome(api);
    const replies = await Promise.all([1, 2, 3].map((n) => api.update(id, { version: 1, title: `Edit ${n}` })));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    const winner = replies.find(({ status }) => status === 200)!.json;
    for (const { status, json } of replies) if (status === 409) expect(json.error.details.trip).toEqual(winner);
    expect((await api.get(id)).json).toEqual(winner);
  });

  it('undoes everything when an edit fails halfway', async () => {
    const trip = await parisAndRome(api);
    const failing = mutateTrip(user, trip.id, 1, 'edit', async (tx) => {
      await tx.update(trips).set({ title: 'Half done' });
      throw new Error('stop');
    });
    await expect(failing).rejects.toThrow('stop');
    expect((await api.get(trip.id)).json).toEqual(trip);
  });
});

describe('deleting a trip', () => {
  it('removes it, with everything in it', async () => {
    const trip = await fullTrip(db, api, [[0], [1]]);
    expect(errorOf(await api.remove(trip.id, { version: 9 }))).toEqual([409, 'STALE_VERSION']);
    expect(errorOf(await api.remove(trip.id, { version: 1, confirm: true }))).toEqual([400, 'BAD_INPUT']);
    expect(await api.remove(trip.id, { version: 1 })).toMatchObject({ status: 200, json: null });
    expect(errorOf(await api.get(trip.id))).toEqual([404, 'NOT_FOUND']);
    expect(await db.$count(plannedActivities)).toBe(0);
  });
});

describe('access', () => {
  const everyRoute = (as: TripApi, id: string, stopId: string) => [
    as.get(id),
    as.update(id, { version: 1, title: 'Mine' }),
    as.addStop(id, { version: 1, cityKey: 'rome', nights: 0 }),
    as.updateStop(id, stopId, { version: 1, nights: 1 }),
    as.removeStop(id, stopId, { version: 1 }),
    as.orderStops(id, { version: 1, stopIds: [stopId] }),
    as.addActivity(id, stopId, { version: 1, name: 'Walk', dayOffset: 0 }),
    as.updateActivity(id, randomUUID(), { version: 1, note: 'x' }),
    as.removeActivity(id, randomUUID(), { version: 1 }),
    as.orderActivities(id, stopId, { version: 1, dayOffset: 0, activityIds: [] }),
    as.addExpense(id, { version: 1, title: 'Taxi', category: 'transport', amountMinor: 1 }),
    as.updateExpense(id, randomUUID(), { version: 1, title: 'x' }),
    as.removeExpense(id, randomUUID(), { version: 1 }),
    as.updateEstimates(id, { version: 1, food: false }),
    as.changeCurrency(id, { version: 1, currency: 'USD' }),
    as.remove(id, { version: 1 }),
  ];

  it('defect 14: someone else’s trip and an unknown one give the same 404 everywhere', async () => {
    const trip = await parisAndRome(api);
    for (const id of [trip.id, randomUUID(), 'abc', `${trip.id}x`, "'"]) {
      for (const reply of await Promise.all(everyRoute(otherApi, id, trip.stops[0].id))) {
        expect(reply.status).toBe(404);
        expect(reply.json.error).toEqual({ code: 'NOT_FOUND', ref: expect.any(String) });
      }
    }
    // An old version is not a way to find out either.
    expect((await otherApi.update(trip.id, { version: 7, title: 'x' })).status).toBe(404);
    expect((await otherApi.list()).json).toEqual([]);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('needs a login on every route', async () => {
    const trip = await parisAndRome(api);
    const nobody = tripApi();
    const replies = await Promise.all([
      nobody.list(),
      nobody.create({}),
      ...everyRoute(nobody, trip.id, trip.stops[0].id),
    ]);
    expect(replies.map(({ status }) => status)).toEqual(replies.map(() => 401));
  });

  it('follows the role: viewers only look, and editors cannot delete', async () => {
    const trip = await parisAndRome(api);
    await db.insert(tripMembers).values({ tripId: trip.id, userId: other, role: 'viewer' });
    expect((await otherApi.get(trip.id)).json.role).toBe('viewer');
    expect((await otherApi.list()).json).toHaveLength(1);
    expect(errorOf(await otherApi.update(trip.id, { version: 1, title: 'x' }))).toEqual([403, 'FORBIDDEN']);

    await db.update(tripMembers).set({ role: 'editor' }).where(eq(tripMembers.userId, other));
    expect((await otherApi.update(trip.id, { version: 1, title: 'x' })).json).toMatchObject({ title: 'x', role: 'editor' });
    expect(errorOf(await otherApi.remove(trip.id, { version: 2 }))).toEqual([403, 'FORBIDDEN']);
  });
});

describe('the list of trips', () => {
  const titles = async (query?: Record<string, string>) =>
    ((await api.list(query)).json as TripSummary[]).map((trip) => trip.title);

  it('shows summaries, soonest first, with the same total as the trip', async () => {
    const full = await fullTrip(db, api, [[0, null], [4]]);
    // One group cost, so that both kinds are in the total.
    await db
      .update(plannedActivities)
      .set({ costBasis: 'group', costMinor: 777 })
      .where(sql`${plannedActivities.dayOffset} is null`);
    await db.insert(plannedActivities).values({ stopId: full.stops[0].id, name: 'No price', position: 9 });
    await db.insert(plannedActivities).values({ stopId: full.stops[1].id, name: 'No price either', position: 9 });
    const trip: TripView = (await api.get(full.id)).json;
    await api.create({ title: 'Sooner', startDate: '2026-01-01', endDate: '2026-01-02' });
    const { json } = await api.list();
    expect(json.map((summary: TripSummary) => summary.title)).toEqual(['Sooner', 'Paris and Rome']);
    expect(json[0]).toMatchObject({ cities: [], totalMinor: 0 });
    expect(json[1]).toEqual({
      id: trip.id,
      title: trip.title,
      coverUrl: trip.coverUrl,
      startDate: trip.startDate,
      endDate: trip.endDate,
      travellers: 2,
      currency: 'INR',
      targetMinor: 9_000_000,
      totalMinor: trip.budget.totalMinor,
      unpricedActivities: 2,
      isPublic: false,
      version: 1,
      role: 'owner',
      memberCount: 1,
      cities: trip.stops.map((stop) => stop.city),
    });
  });

  it('searches names, notes and cities, ignoring case and accents', async () => {
    await parisAndRome(api);
    await api.create({ title: 'Été à la mer', startDate: '2027-07-01', endDate: '2027-07-02', note: '100% rest' });
    expect(await titles({ q: 'ETE' })).toEqual(['Été à la mer']);
    expect(await titles({ q: 'rome' })).toEqual(['Paris and Rome']);
    expect(await titles({ q: 'france' })).toEqual(['Paris and Rome']);
    expect(await titles({ q: '%' })).toEqual(['Été à la mer']);
    expect(await titles({ q: 'zzz' })).toEqual([]);
    expect(await titles({ q: ' ' })).toHaveLength(2);
  });

  it('takes as many queries for many trips and stops as for one', async () => {
    const one = await parisAndRome(api);
    const listOne = await countQueries(() => api.list());
    const viewOne = await countQueries(() => api.get(one.id));
    expect(listOne).toBeGreaterThan(0);
    const stops = Array.from({ length: 9 }, () => ({ cityKey: 'rome', nights: 1 }));
    const created = await Promise.all([1, 2, 3].map(() => api.create({ stops })));
    expect(await countQueries(() => api.list())).toBe(listOne);
    expect(await countQueries(() => api.get(created[0].json.id))).toBe(viewOne);
  });
});

it('shows a planned catalogue activity with its key', async () => {
  const trip = await parisAndRome(api);
  const [tour] = await db.select().from(activities).where(eq(activities.key, 'act-rome-1'));
  await db.insert(plannedActivities).values({
    stopId: trip.stops[1].id,
    activityId: tour.id,
    name: tour.name,
    category: tour.category,
    dayOffset: 1,
    position: 0,
  });
  const { json } = await api.get(trip.id);
  expect(json.stops[1].activities).toEqual([
    {
      id: expect.any(String),
      activityKey: 'act-rome-1',
      name: tour.name,
      category: tour.category,
      imageUrl: null,
      dayOffset: 1,
      startTime: null,
      durationMin: null,
      costMinor: null,
      costBasis: 'person',
      note: '',
      position: 0,
      lat: null,
      lng: null,
      source: null,
    },
  ]);
});

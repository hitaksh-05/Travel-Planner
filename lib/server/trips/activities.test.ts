import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '@/lib/domain/dates';
import type { PlannedActivity, TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, exchangeRates, plannedActivities } from '../db/schema';
import { testDb } from '../testing';
import { addUsers, fullTrip, parisAndRome, tripApi, type TripApi } from './testTrips';

let db: Db;
let reset: () => Promise<void>;
let api: TripApi;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  api = tripApi((await addUsers(db))[0]);
});

type Reply = Awaited<ReturnType<TripApi['get']>>;
const errorOf = ({ status, json }: Reply) => [status, json.error.code];
const issuesOf = ({ json }: Reply) => json.error.details.issues;

/** Runs edits one after another, each on the version before it, and returns the last trip. */
async function inTurn(trip: TripView, ...edits: ((trip: TripView) => Promise<Reply>)[]): Promise<TripView> {
  let latest = trip;
  for (const edit of edits) {
    const { status, json } = await edit(latest);
    expect(json).toMatchObject({ version: latest.version + 1 });
    expect(status).toBe(200);
    latest = json;
  }
  return latest;
}
const allActivities = (trip: TripView) => trip.stops.flatMap((stop) => stop.activities);
const named = (trip: TripView, name: string): PlannedActivity => allActivities(trip).find((a) => a.name === name)!;
/** Names on one day of the first stop, in order. */
const day = (trip: TripView, dayOffset: number | null) =>
  trip.stops[0].activities.filter((a) => a.dayOffset === dayOffset).map((a) => a.name);

const add = (name: string, body: object = {}) => (trip: TripView) =>
  api.addActivity(trip.id, trip.stops[0].id, { version: trip.version, name, dayOffset: 0, ...body });
const change = (name: string, body: object) => (trip: TripView) =>
  api.updateActivity(trip.id, named(trip, name).id, { version: trip.version, ...body });
const remove = (name: string) => (trip: TripView) =>
  api.removeActivity(trip.id, named(trip, name).id, { version: trip.version });
const order = (dayOffset: number | null, names: string[]) => (trip: TripView) =>
  api.orderActivities(trip.id, trip.stops[0].id, {
    version: trip.version,
    dayOffset,
    activityIds: names.map((name) => named(trip, name).id),
  });

describe('adding an activity', () => {
  it('copies a catalogue item, with its cost per person in the trip’s currency and no invented time', async () => {
    await db.insert(exchangeRates).values({ currency: 'USD', rate: 0.012, date: '2027-01-01' });
    const trip = (await api.create({ currency: 'USD', travellers: 2, stops: [{ cityKey: 'paris', nights: 3 }] })).json;
    const [tour] = await db.select().from(activities).where(eq(activities.key, 'act-paris-1'));
    expect(tour.costInr).toBe(3200);
    const { status, json } = await api.addActivity(trip.id, trip.stops[0].id, {
      version: 1,
      activityKey: 'act-paris-1',
      dayOffset: 3,
    });
    expect(status).toBe(200);
    expect(json.stops[0].activities).toEqual([
      {
        id: expect.any(String),
        activityKey: 'act-paris-1',
        name: tour.name,
        category: tour.category,
        imageUrl: tour.imageUrl,
        dayOffset: 3,
        startTime: null,
        durationMin: tour.durationMin,
        costMinor: 3840,
        costBasis: 'person',
        note: '',
        position: 0,
        lat: null,
        lng: null,
        source: null,
      },
    ]);
    expect(json.budget.categories.activities.totalMinor).toBe(2 * 3840);
    expect(json.budget.days[3].totalMinor - trip.budget.days[3].totalMinor).toBe(2 * 3840);
  });

  it('takes the traveller’s own, with or without details', async () => {
    const trip = await parisAndRome(api);
    const details = {
      category: 'food',
      costMinor: 50_000,
      costBasis: 'group',
      startTime: '19:30',
      durationMin: 90,
      note: 'line 1\nline 2',
    };
    const after = await inTurn(trip, add('🍷 عشاء', details), add('Walk'));
    expect(after.stops[0].activities).toEqual([
      expect.objectContaining({ ...details, name: '🍷 عشاء', activityKey: null, imageUrl: null, dayOffset: 0 }),
      expect.objectContaining({
        name: 'Walk',
        category: 'other',
        costMinor: null,
        costBasis: 'person',
        startTime: null,
        durationMin: null,
        note: '',
      }),
    ]);
  });

  it('changes nothing else', async () => {
    const before = await fullTrip(db, api, [[0, null], [2]]);
    const after = await inTurn(before, add('Free walk', { dayOffset: 1 }));
    expect(after).toEqual({
      ...before,
      version: 2,
      budget: { ...before.budget, unpricedActivities: 1 },
      stops: [
        {
          ...before.stops[0],
          activities: [before.stops[0].activities[0], named(after, 'Free walk'), before.stops[0].activities[1]],
        },
        before.stops[1],
      ],
    });
  });

  it.each([
    [{ dayOffset: 4 }, [{ path: 'dayOffset', code: 'too_big' }]],
    [{ dayOffset: -1 }, undefined],
    [{ dayOffset: 0.5 }, undefined],
    [{ dayOffset: undefined }, undefined],
    [{ startTime: '9:30' }, undefined],
    [{ startTime: '24:00' }, undefined],
    [{ startTime: '' }, undefined],
    [{ durationMin: 0 }, undefined],
    [{ name: ' ' }, undefined],
    [{ name: 'a\nb' }, undefined],
    [{ name: undefined }, [{ path: 'name', code: 'missing' }]],
    [{ category: 'sleep' }, undefined],
    [{ costMinor: -1 }, undefined],
    [{ costMinor: 0.5 }, undefined],
    [{ costMinor: 1e12 + 1 }, undefined],
    [{ costBasis: 'each' }, undefined],
    [{ position: 0 }, undefined],
    [{ confirm: true }, undefined],
    // From another city, and unknown.
    [{ name: undefined, activityKey: 'act-rome-1' }, [{ path: 'activityKey', code: 'unknown' }]],
    [{ name: undefined, activityKey: 'act-nowhere-1' }, [{ path: 'activityKey', code: 'unknown' }]],
    // A catalogue item has its own name and cost.
    [{ activityKey: 'act-paris-1' }, [{ path: 'name', code: 'custom_only' }]],
    [{ name: undefined, activityKey: 'act-paris-1', costMinor: 5 }, [{ path: 'costMinor', code: 'custom_only' }]],
  ])('refuses %j', async (body, issues) => {
    const trip = await parisAndRome(api);
    const reply = await add('Walk', body)(trip);
    expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
    if (issues) expect(issuesOf(reply)).toEqual(issues);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('stops at 200 in one city', async () => {
    const trip = await parisAndRome(api);
    const rows = Array.from({ length: 199 }, (_, position) => ({
      stopId: trip.stops[0].id,
      name: `${position}`,
      dayOffset: position % 4,
      position,
    }));
    await db.insert(plannedActivities).values(rows);
    const full = await inTurn(trip, add('Number 200'));
    const reply = await add('Number 201')(full);
    expect(errorOf(reply)).toEqual([409, 'LIMIT_REACHED']);
    expect(reply.json.error.details).toEqual({ max: 200 });
    // Another city still has room.
    const elsewhere = { version: 2, name: 'Walk', dayOffset: 0 };
    expect((await api.addActivity(trip.id, trip.stops[1].id, elsewhere)).status).toBe(200);
  });
});

describe('changing an activity', () => {
  it.each([
    { dayOffset: 3 },
    { dayOffset: null },
    { startTime: '08:00' },
    { startTime: null },
    { durationMin: 45 },
    { durationMin: null },
    { costMinor: 7 },
    { costBasis: 'group' },
    { note: '' },
    { name: 'Louvre' },
    { category: 'culture' },
  ])('defect 1: %j changes nothing else', async (body) => {
    const before = await fullTrip(db, api, [[0, null], [2]]);
    const [target] = before.stops[0].activities;
    const { status, json: after } = await api.updateActivity(before.id, target.id, { version: 1, ...body });
    expect(status).toBe(200);
    const byId = (trip: TripView) => Object.fromEntries(allActivities(trip).map((a) => [a.id, a]));
    expect(byId(after)).toEqual({
      ...byId(before),
      [target.id]: { ...target, ...body, position: byId(after)[target.id].position },
    });
    const rest = ({ stops, ...trip }: TripView) => ({
      ...trip,
      stops: stops.map((stop) => ({ ...stop, activities: [] })),
      budget: { accommodation: trip.budget.categories.accommodation, food: trip.budget.categories.food },
      version: 0,
    });
    expect(rest(after)).toEqual(rest(before));
  });

  it('keeps the name and type of a catalogue item, while its cost can change', async () => {
    const trip = await inTurn(await parisAndRome(api), add('', { name: undefined, activityKey: 'act-paris-1' }));
    const [tour] = trip.stops[0].activities;
    for (const [field, value] of [['name', 'Mine'], ['name', tour.name], ['category', 'food']]) {
      const reply = await api.updateActivity(trip.id, tour.id, { version: 2, [field]: value });
      expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
      expect(issuesOf(reply)).toEqual([{ path: field, code: 'custom_only' }]);
    }
    expect((await api.get(trip.id)).json).toEqual(trip);
    const cost = { costMinor: 1, costBasis: 'group' };
    const { json } = await api.updateActivity(trip.id, tour.id, { version: 2, ...cost });
    expect(json.stops[0].activities).toEqual([{ ...tour, ...cost }]);
  });

  it.each([
    { dayOffset: 4 },
    { dayOffset: -1 },
    { startTime: 'noon' },
    { costMinor: -1 },
    { costMinor: 1.5 },
    { costMinor: 1e12 + 1 },
    { name: '' },
    { activityKey: 'act-paris-1' },
    { stopId: randomUUID() },
  ])('refuses %j', async (body) => {
    const trip = await inTurn(await parisAndRome(api), add('Walk'));
    expect(errorOf(await change('Walk', body)(trip))).toEqual([400, 'BAD_INPUT']);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('takes a price away and keeps a typed 0 as free', async () => {
    const trip = await inTurn(await parisAndRome(api), add('Walk', { costMinor: 500 }), add('Park', { costMinor: 0 }));
    expect(trip.budget.unpricedActivities).toBe(0);
    const after = await inTurn(trip, change('Walk', { costMinor: null }));
    expect(after.stops[0].activities.map(({ costMinor }) => costMinor)).toEqual([null, 0]);
    expect(after.budget).toMatchObject({ unpricedActivities: 1, categories: { activities: { totalMinor: 0 } } });
  });

  it('copies an unknown price of the catalogue as unknown', async () => {
    await db.update(activities).set({ costInr: null }).where(eq(activities.key, 'act-paris-1'));
    const trip = await parisAndRome(api);
    const { json } = await api.addActivity(trip.id, trip.stops[0].id, { version: 1, activityKey: 'act-paris-1', dayOffset: 0 });
    expect(json.stops[0].activities[0].costMinor).toBeNull();
  });

  it('accepts a change of nothing', async () => {
    const trip = await inTurn(await parisAndRome(api), add('Walk'));
    expect(await inTurn(trip, change('Walk', {}))).toEqual({ ...trip, version: 3 });
  });

  it('moves with its city, because the day is counted from arrival', async () => {
    const trip = await fullTrip(db, api, [[1], [2]]);
    const dateOf = ({ stops }: TripView, name: string) => {
      const stop = stops.find((s) => s.activities.some((a) => a.name === name))!;
      return addDays(stop.arrival, stop.activities[0].dayOffset!);
    };
    expect(dateOf(trip, 'Paris 0')).toBe('2027-03-02');
    const [paris, rome] = trip.stops.map((stop) => stop.id);
    const { json } = await api.orderStops(trip.id, { version: 1, stopIds: [rome, paris] });
    expect(allActivities(json).map((a) => a.dayOffset)).toEqual([2, 1]);
    expect([dateOf(json, 'Rome 0'), dateOf(json, 'Paris 0')]).toEqual(['2027-03-03', '2027-03-06']);
  });
});

describe('the order within a day', () => {
  const abc = async () => inTurn(await parisAndRome(api), add('A'), add('B'), add('C'));

  it('is the order of adding, after the timed ones', async () => {
    const trip = await inTurn(await abc(), add('Late', { startTime: '20:00' }), add('Early', { startTime: '08:00' }));
    expect(day(trip, 0)).toEqual(['Early', 'Late', 'A', 'B', 'C']);
  });

  it('can be changed, and stays after adding and removing', async () => {
    const trip = await inTurn(await abc(), order(0, ['C', 'A', 'B']), add('D'), remove('A'), add('E'));
    expect(day(trip, 0)).toEqual(['C', 'B', 'D', 'E']);
  });

  it('puts an activity moved from another day last, also after reordering', async () => {
    const trip = await inTurn(
      await abc(),
      add('X', { dayOffset: 1 }),
      order(0, ['C', 'B', 'A']),
      change('X', { dayOffset: 0 }),
      change('B', { dayOffset: 1 }),
      change('B', { dayOffset: 0 }),
    );
    expect(day(trip, 0)).toEqual(['C', 'A', 'X', 'B']);
    expect(day(trip, 1)).toEqual([]);
  });

  it('puts an activity that loses its time last, and leaves the others alone', async () => {
    const timed = await inTurn(await abc(), change('A', { startTime: '10:00' }), order(0, ['C', 'B']));
    expect(day(timed, 0)).toEqual(['A', 'C', 'B']);
    expect(day(await inTurn(timed, change('A', { startTime: null })), 0)).toEqual(['C', 'B', 'A']);
  });

  it('puts an activity that gains a time after the others of that time', async () => {
    const trip = await inTurn(
      await abc(),
      change('A', { startTime: '10:00' }),
      order(0, ['B', 'C']),
      change('B', { startTime: '10:00' }),
    );
    expect(day(trip, 0)).toEqual(['A', 'B', 'C']);
    expect(named(trip, 'B').position).toBeGreaterThan(named(trip, 'A').position);
  });

  it('does not change when an activity is given the day or empty time it has', async () => {
    const trip = await inTurn(await abc(), change('A', { dayOffset: 0, startTime: null, note: 'x' }));
    expect(day(trip, 0)).toEqual(['A', 'B', 'C']);
  });

  it('gives untimed activities of one day different positions', async () => {
    const trip = await inTurn(
      await abc(),
      add('T', { startTime: '09:00' }),
      order(0, ['B', 'C', 'A']),
      change('T', { startTime: null }),
      change('C', { startTime: '07:00' }),
      add('D'),
      change('C', { startTime: null }),
    );
    expect(day(trip, 0)).toEqual(['B', 'A', 'T', 'D', 'C']);
    expect(new Set(trip.stops[0].activities.map((a) => a.position)).size).toBe(5);
  });

  it('covers every unscheduled activity, because those are not sorted by time', async () => {
    const trip = await inTurn(
      await abc(),
      change('B', { dayOffset: null, startTime: '09:00' }),
      change('A', { dayOffset: null }),
    );
    expect(day(trip, null)).toEqual(['B', 'A']);
    expect(errorOf(await order(null, ['A'])(trip))).toEqual([400, 'BAD_INPUT']);
    expect(day(await inTurn(trip, order(null, ['A', 'B'])), null)).toEqual(['A', 'B']);
  });

  it('refuses lists that are not exactly the untimed activities of that day', async () => {
    const trip = await inTurn(
      await abc(),
      add('Timed', { startTime: '10:00' }),
      add('Tomorrow', { dayOffset: 1 }),
      (t) => api.addActivity(t.id, t.stops[1].id, { version: t.version, name: 'Rome', dayOffset: 0 }),
    );
    const { version } = trip;
    const idOf = (name: string) => named(trip, name).id;
    const ids = ['A', 'B', 'C'].map(idOf);
    const send = (body: object) => api.orderActivities(trip.id, trip.stops[0].id, { version, dayOffset: 0, ...body });
    for (const activityIds of [
      [],
      ids.slice(1),
      [ids[0], ids[0], ids[1]],
      [...ids, idOf('Timed')],
      [...ids, idOf('Tomorrow')],
      [...ids.slice(1), idOf('Rome')],
      [...ids.slice(1), 'abc'],
      undefined,
    ]) {
      expect(errorOf(await send({ activityIds }))).toEqual([400, 'BAD_INPUT']);
    }
    expect(issuesOf(await send({ activityIds: [], dayOffset: 4 }))).toEqual([{ path: 'dayOffset', code: 'too_big' }]);
    expect(errorOf(await send({ activityIds: ids, confirm: true }))).toEqual([400, 'BAD_INPUT']);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });
});

it('deletes one activity and nothing else', async () => {
  const before = await fullTrip(db, api, [[0, 1], [2]]);
  const [first, second] = before.stops[0].activities;
  const { status, json: after } = await api.removeActivity(before.id, first.id, { version: 1 });
  expect(status).toBe(200);
  expect(after).toEqual({
    ...before,
    version: 2,
    stops: [{ ...before.stops[0], activities: [second] }, before.stops[1]],
    budget: after.budget,
  });
  expect(before.budget.totalMinor - after.budget.totalMinor).toBe(2 * 1_000);
});

it('gives 404 for a city or activity of another trip, and refuses old versions', async () => {
  const trip = await fullTrip(db, api, [[0], []]);
  const other = await fullTrip(db, api, [[0], []]);
  const [target] = trip.stops[0].activities;
  const [stop] = trip.stops;
  const walk = { version: 1, name: 'Walk', dayOffset: 0 };
  for (const id of [other.stops[0].activities[0].id, randomUUID(), 'abc']) {
    expect((await api.updateActivity(trip.id, id, { version: 1, note: 'x' })).status).toBe(404);
    expect((await api.removeActivity(trip.id, id, { version: 1 })).status).toBe(404);
  }
  for (const id of [other.stops[0].id, randomUUID(), 'abc']) {
    expect((await api.addActivity(trip.id, id, walk)).status).toBe(404);
    expect((await api.orderActivities(trip.id, id, { version: 1, dayOffset: 0, activityIds: [] })).status).toBe(404);
  }
  const replies = await Promise.all([
    api.addActivity(trip.id, stop.id, { ...walk, version: 9 }),
    api.updateActivity(trip.id, target.id, { version: 9, note: 'x' }),
    api.removeActivity(trip.id, target.id, { version: 9 }),
    api.orderActivities(trip.id, stop.id, { version: 9, dayOffset: 0, activityIds: [] }),
  ]);
  for (const reply of replies) {
    expect(errorOf(reply)).toEqual([409, 'STALE_VERSION']);
    expect(reply.json.error.details.trip).toEqual(trip);
  }
  expect((await api.get(other.id)).json).toEqual(other);
});

it('review focus 5: a one-day trip in the past has a correct view and budget', async () => {
  const trip = (
    await api.create({
      startDate: '2020-02-29',
      endDate: '2020-02-29',
      travellers: 2,
      stops: [{ cityKey: 'paris', nights: 0 }],
    })
  ).json as TripView;
  const food = trip.budget.categories.food.totalMinor;
  expect(food).toBeGreaterThan(0);
  const after = await inTurn(trip, add('Lunch', { costMinor: 1_500 }));
  expect(after).toMatchObject({ startDate: '2020-02-29', endDate: '2020-02-29', unplannedNights: 0 });
  expect(after.stops).toMatchObject([{ arrival: '2020-02-29', departure: '2020-02-29', nights: 0 }]);
  expect(day(after, 0)).toEqual(['Lunch']);
  expect(after.budget).toMatchObject({
    totalMinor: food + 3_000,
    unscheduledMinor: 0,
    categories: { accommodation: { totalMinor: 0 }, activities: { totalMinor: 3_000 } },
    days: [{ date: '2020-02-29', totalMinor: food + 3_000 }],
  });
  expect(errorOf(await add('Dinner', { dayOffset: 1 })(after))).toEqual([400, 'BAD_INPUT']);
});

import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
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

const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const spans = (trip: TripView) => trip.stops.map((s) => [s.city.key, s.arrival, s.departure]);
/** Expects a question, and that asking changed nothing. */
async function expectAsked(before: TripView, reply: Awaited<ReturnType<TripApi['get']>>, details: object) {
  expect(errorOf(reply)).toEqual([409, 'CONFIRM_REQUIRED']);
  expect(reply.json.error.details).toEqual(details);
  expect((await api.get(before.id)).json).toEqual(before);
}

describe('adding a city', () => {
  it('puts it last, using unplanned nights', async () => {
    const trip = await parisAndRome(api);
    const { json } = await api.addStop(trip.id, { version: 1, cityKey: 'paris', nights: 2 });
    expect(json).toMatchObject({ endDate: '2027-03-10', unplannedNights: 0, version: 2 });
    expect(spans(json)).toEqual([
      ['paris', '2027-03-01', '2027-03-04'],
      ['rome', '2027-03-04', '2027-03-08'],
      ['paris', '2027-03-08', '2027-03-10'],
    ]);
  });

  it('asks before making the trip longer', async () => {
    const trip = await parisAndRome(api);
    const body = { version: 1, cityKey: 'tokyo', nights: 5 };
    await expectAsked(trip, await api.addStop(trip.id, body), { kind: 'extend', nights: 3 });
    await expectAsked(trip, await api.addStop(trip.id, { ...body, confirm: false }), { kind: 'extend', nights: 3 });
    const { json } = await api.addStop(trip.id, { ...body, confirm: true });
    expect(json).toMatchObject({ endDate: '2027-03-13', unplannedNights: 0 });
    expect(json.stops).toHaveLength(3);
  });

  it.each([
    { cityKey: 'atlantis', nights: 1 },
    { cityKey: 'rome', nights: 366 },
    { cityKey: 'rome', nights: -1 },
    { cityKey: 'rome', nights: 1.5 },
    { cityKey: 'rome' },
    { cityKey: 'rome', nights: 1, position: 0 },
    // Fits a stop, but would make the trip 367 nights.
    { cityKey: 'rome', nights: 360, confirm: true },
  ])('refuses %j', async (body) => {
    const trip = await parisAndRome(api);
    expect(errorOf(await api.addStop(trip.id, { version: 1, ...body }))).toEqual([400, 'BAD_INPUT']);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('stops at 50', async () => {
    const stops = Array.from({ length: 49 }, () => ({ cityKey: 'rome', nights: 0 }));
    const { id } = (await api.create({ stops })).json;
    expect((await api.addStop(id, { version: 1, cityKey: 'rome', nights: 0 })).json.stops).toHaveLength(50);
    expect(errorOf(await api.addStop(id, { version: 2, cityKey: 'rome', nights: 0 }))).toEqual([409, 'LIMIT_REACHED']);
  });
});

describe('changing the nights of a city', () => {
  it('moves the later cities', async () => {
    const trip = await parisAndRome(api);
    const { json } = await api.updateStop(trip.id, trip.stops[0].id, { version: 1, nights: 5 });
    expect(json.unplannedNights).toBe(0);
    expect(spans(json)).toEqual([
      ['paris', '2027-03-01', '2027-03-06'],
      ['rome', '2027-03-06', '2027-03-10'],
    ]);
  });

  it('asks before making the trip longer', async () => {
    const trip = await parisAndRome(api);
    const change = { version: 1, nights: 6 };
    const [{ id }] = trip.stops;
    await expectAsked(trip, await api.updateStop(trip.id, id, change), { kind: 'extend', nights: 1 });
    expect((await api.updateStop(trip.id, id, { ...change, confirm: true })).json.endDate).toBe('2027-03-11');
  });

  it('asks before unscheduling activities on the lost days', async () => {
    const trip = await fullTrip(db, api, [[0, 2, 3, null], [4]]);
    const [{ id }] = trip.stops;
    await expectAsked(trip, await api.updateStop(trip.id, id, { version: 1, nights: 1 }), {
      kind: 'unschedule',
      count: 2,
    });
    const { json } = await api.updateStop(trip.id, id, { version: 1, nights: 1, confirm: true });
    const offsets = (json as TripView).stops.map((stop) => stop.activities.map((a) => a.dayOffset));
    expect(offsets).toEqual([[0, null, null, null], [4]]);
    expect(json.unplannedNights).toBe(4);
  });

  it('puts displaced activities last, also those with a time', async () => {
    // The first one of each stop is at 09:30.
    const trip = await fullTrip(db, api, [[3, null, null], []]);
    expect(trip.stops[0].activities.map((a) => a.name)).toEqual(['Paris 0', 'Paris 1', 'Paris 2']);
    const { json } = await api.updateStop(trip.id, trip.stops[0].id, { version: 1, nights: 1, confirm: true });
    const displaced = (json as TripView).stops[0].activities;
    expect(displaced.map((a) => a.name)).toEqual(['Paris 1', 'Paris 2', 'Paris 0']);
    expect(displaced[2]).toMatchObject({ dayOffset: null, startTime: '09:30' });
  });

  it('does not ask when no activity loses its day', async () => {
    const trip = await fullTrip(db, api, [[0, 2], []]);
    // The departure day of a 2-night stop is day 2.
    expect((await api.updateStop(trip.id, trip.stops[0].id, { version: 1, nights: 2 })).status).toBe(200);
  });
});

describe('removing a city', () => {
  it('closes the gap', async () => {
    const trip = await parisAndRome(api);
    const { json } = await api.removeStop(trip.id, trip.stops[0].id, { version: 1 });
    expect(spans(json)).toEqual([['rome', '2027-03-01', '2027-03-05']]);
    expect(json).toMatchObject({ endDate: '2027-03-10', unplannedNights: 5 });
    // Its place can be used again.
    expect((await api.addStop(trip.id, { version: 2, cityKey: 'paris', nights: 0 })).json.stops).toHaveLength(2);
  });

  it('asks first when it has activities', async () => {
    const trip = await fullTrip(db, api, [[0, null], [1]]);
    const [{ id }, rome] = trip.stops;
    await expectAsked(trip, await api.removeStop(trip.id, id, { version: 1 }), { kind: 'removeStop', activities: 2 });
    const { json } = await api.removeStop(trip.id, id, { version: 1, confirm: true });
    expect(json.stops).toMatchObject([{ id: rome.id, activities: rome.activities }]);
  });
});

describe('ordering cities', () => {
  it('defect 7: dates follow the route order', async () => {
    const trip = await fullTrip(db, api, [[0, 3], [4]]);
    expect(spans(trip)[1]).toEqual(['rome', '2027-03-04', '2027-03-08']);
    const [paris, rome] = trip.stops;
    const { json } = await api.orderStops(trip.id, { version: 1, stopIds: [rome.id, paris.id] });
    expect(spans(json)).toEqual([
      ['rome', '2027-03-01', '2027-03-05'],
      ['paris', '2027-03-05', '2027-03-08'],
    ]);
    expect(json.stops.map((s: { activities: unknown }) => s.activities)).toEqual([rome.activities, paris.activities]);
  });

  it('refuses lists that are not exactly the cities of the trip', async () => {
    const trip = await parisAndRome(api);
    const [a, b] = trip.stops.map((stop) => stop.id);
    for (const stopIds of [[a], [], [a, b, randomUUID()], [a, a], [a, b, b], [a, 'abc'], undefined]) {
      expect(errorOf(await api.orderStops(trip.id, { version: 1, stopIds }))).toEqual([400, 'BAD_INPUT']);
    }
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('goes ahead when something was agreed to that is not needed', async () => {
    const trip = await parisAndRome(api);
    const stopIds = trip.stops.map((stop) => stop.id);
    expect((await api.orderStops(trip.id, { version: 1, stopIds, confirm: true })).status).toBe(200);
  });
});

it('gives 404 for a city of another trip, and refuses old versions', async () => {
  const trip = await parisAndRome(api);
  const elsewhere = (await parisAndRome(api)).stops[0].id;
  for (const stopId of [elsewhere, randomUUID(), 'abc']) {
    expect((await api.updateStop(trip.id, stopId, { version: 1, nights: 1 })).status).toBe(404);
    expect((await api.removeStop(trip.id, stopId, { version: 1, confirm: true })).status).toBe(404);
  }
  const [stop] = trip.stops;
  const replies = await Promise.all([
    api.addStop(trip.id, { version: 9, cityKey: 'rome', nights: 0 }),
    api.updateStop(trip.id, stop.id, { version: 9, nights: 1 }),
    api.removeStop(trip.id, stop.id, { version: 9 }),
    api.orderStops(trip.id, { version: 9, stopIds: [] }),
  ]);
  for (const reply of replies) {
    expect(errorOf(reply)).toEqual([409, 'STALE_VERSION']);
    expect(reply.json.error.details.trip).toEqual(trip);
  }
});

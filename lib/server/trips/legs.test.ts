import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { cities, exchangeRates, plannedActivities, stops, tripLegs, tripMembers, trips } from '../db/schema';
import { testDb } from '../testing';
import { addUsers, parisAndRome, tripApi, type TripApi } from './testTrips';

let db: Db;
let reset: () => Promise<void>;
let ana: string;
let ben: string;
let api: TripApi;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [ana, ben] = await addUsers(db);
  // These come with the towns, which are not loaded here.
  for (const [key, timeZone] of [['paris', 'Europe/Paris'], ['rome', 'Europe/Rome'], ['london', 'Europe/London']]) {
    await db.update(cities).set({ timeZone }).where(eq(cities.key, key));
  }
  api = tripApi(ana);
});

const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const pair = ({ stops: route }: TripView, i = 0) => ({ fromStopId: route[i].id, toStopId: route[i + 1].id });
const DEPART = { date: '2027-03-04', time: '10:00' };
const ARRIVE = { date: '2027-03-04', time: '12:05' };
const TIMES = { depart: DEPART, arrive: ARRIVE };
const saved = async (reply: ReturnType<TripApi['setLeg']>): Promise<TripView> => {
  const { status, json } = await reply;
  expect(status, JSON.stringify(json)).toBe(200);
  return json;
};
/** Paris, Rome and London, with times and a cost on both ways. */
async function booked(): Promise<TripView> {
  const { json } = await api.create({ stops: ['paris', 'rome', 'london'].map((cityKey) => ({ cityKey, nights: 2 })) });
  const first = await saved(api.setLeg(json.id, { version: 1, ...pair(json), mode: 'car', costMinor: 5_000 }));
  return saved(api.setLeg(json.id, { version: 2, ...pair(first, 1), depart: DEPART }));
}
async function expectAsked(before: TripView, reply: Awaited<ReturnType<TripApi['get']>>, details: object) {
  expect(errorOf(reply)).toEqual([409, 'CONFIRM_REQUIRED']);
  expect(reply.json.error.details).toEqual(details);
  expect((await api.get(before.id)).json).toEqual(before);
}

describe('travel between stops', () => {
  it('is suggested until it is chosen, and has no cost', async () => {
    const trip = await parisAndRome(api);
    expect(trip.legs).toEqual([
      { ...pair(trip), km: expect.any(Number), mode: 'flight', estimatedMinutes: 270, minutes: null, depart: null, arrive: null, costMinor: null },
    ]);
    expect(trip.legs[0].km).toBeGreaterThan(1_080);
    expect(trip.budget.categories.transport.totalMinor).toBe(0);
    expect((await api.create({ stops: [{ cityKey: 'rome', nights: 1 }] })).json.legs).toEqual([]);
  });

  it('keeps what was chosen and entered, and changes only what is sent', async () => {
    const trip = await parisAndRome(api);
    const full = await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), mode: 'train', ...TIMES, costMinor: 12_345 }));
    expect(full.version).toBe(2);
    expect(full.legs[0]).toMatchObject({ mode: 'train', ...TIMES, minutes: 125, costMinor: 12_345 });
    const bus = await saved(api.setLeg(trip.id, { version: 2, ...pair(trip), mode: 'bus' }));
    expect(bus.legs[0]).toEqual({ ...full.legs[0], mode: 'bus', estimatedMinutes: null });
    const cleared = await saved(api.setLeg(trip.id, { version: 3, ...pair(trip), arrive: null, costMinor: null }));
    expect(cleared.legs[0]).toMatchObject({ mode: 'bus', depart: DEPART, arrive: null, minutes: null, costMinor: null });
  });

  it('keeps the suggestion when only a cost is entered', async () => {
    const trip = await parisAndRome(api);
    const { legs } = await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), costMinor: 0 }));
    expect(legs[0]).toMatchObject({ mode: 'flight', costMinor: 0 });
  });

  it('refuses what is based on an older version', async () => {
    const trip = await parisAndRome(api);
    const now = await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), mode: 'car' }));
    const late = await api.setLeg(trip.id, { version: 1, ...pair(trip), mode: 'bus' });
    expect(errorOf(late)).toEqual([409, 'STALE_VERSION']);
    expect(late.json.error.details.trip).toEqual(now);
  });

  it('is not open to others, and only to look at for viewers', async () => {
    const trip = await parisAndRome(api);
    const body = { version: 1, ...pair(trip), mode: 'car' };
    expect(errorOf(await tripApi(ben).setLeg(trip.id, body))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await tripApi().setLeg(trip.id, body))).toEqual([401, 'LOGIN_REQUIRED']);
    await db.insert(tripMembers).values({ tripId: trip.id, userId: ben, role: 'viewer' });
    expect(errorOf(await tripApi(ben).setLeg(trip.id, body))).toEqual([403, 'FORBIDDEN']);
  });

  it('refuses stops that do not follow each other, or are of another trip', async () => {
    const trip = await booked();
    const [paris, rome, london] = trip.stops.map(({ id }) => id);
    const other = await parisAndRome(api);
    for (const [fromStopId, toStopId] of [[paris, london], [rome, paris], [london, paris], [paris, paris], [other.stops[0].id, other.stops[1].id], ['x', 'y']]) {
      const reply = await api.setLeg(trip.id, { version: trip.version, fromStopId, toStopId, mode: 'car' });
      expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
      expect(reply.json.error.details.issues).toEqual([{ path: 'toStopId', code: 'not_next' }]);
    }
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it.each([
    [{ mode: 'rocket' }, 'mode'],
    [{ costMinor: -1 }, 'costMinor'],
    [{ depart: { date: '2027-02-30', time: '10:00' } }, 'depart.date'],
    [{ depart: { date: '2027-03-04', time: '25:00' } }, 'depart.time'],
    [{ depart: { date: '2027-03-04' } }, 'depart.time'],
    [{ depart: ARRIVE, arrive: DEPART }, 'arrive.date'],
  ])('refuses %j', async (body, path) => {
    const trip = await parisAndRome(api);
    const reply = await api.setLeg(trip.id, { version: 1, ...pair(trip), ...body });
    expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
    expect(reply.json.error.details.issues[0].path).toBe(path);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('compares a new arrival with the departure that is there already', async () => {
    const trip = await parisAndRome(api);
    await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), depart: ARRIVE }));
    expect(errorOf(await api.setLeg(trip.id, { version: 2, ...pair(trip), arrive: DEPART }))).toEqual([400, 'BAD_INPUT']);
  });

  it('keeps the times but no duration without a time zone', async () => {
    await db.update(cities).set({ timeZone: null }).where(eq(cities.key, 'rome'));
    const trip = await parisAndRome(api);
    const { legs } = await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), ...TIMES }));
    expect(legs[0]).toMatchObject({ ...TIMES, minutes: null });
  });
});

describe('the cost of travel', () => {
  it('counts as transport on its day, in the trip and in the list', async () => {
    const trip = await parisAndRome(api);
    const day = (each: TripView, date: string) => each.budget.days.find((d) => d.date === date)!.totalMinor;
    const undated = await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), costMinor: 70_000 }));
    expect(undated.budget.categories.transport).toEqual({ totalMinor: 70_000, estimateMinor: 0 });
    expect(undated.budget.totalMinor).toBe(trip.budget.totalMinor + 70_000);
    expect(day(undated, '2027-03-04')).toBe(day(trip, '2027-03-04') + 70_000);
    const dated = await saved(api.setLeg(trip.id, { version: 2, ...pair(trip), depart: { date: '2027-03-03', time: '23:00' } }));
    expect(day(dated, '2027-03-03')).toBe(day(trip, '2027-03-03') + 70_000);
    expect((await api.list()).json[0].totalMinor).toBe(undated.budget.totalMinor);
  });

  it('is converted with the currency, and stays unknown if it is', async () => {
    await db.insert(exchangeRates).values([{ currency: 'USD', rate: 0.012, date: '2027-01-01' }]);
    const trip = await booked();
    const { status, json } = await api.changeCurrency(trip.id, { version: trip.version, currency: 'USD' });
    expect(status).toBe(200);
    expect((json as TripView).legs.map(({ costMinor }) => costMinor)).toEqual([60, null]);
  });

  it('stays right when an older version of the app changes the currency without it', async () => {
    await db.insert(exchangeRates).values([
      { currency: 'USD', rate: 0.012, date: '2027-01-01' },
      { currency: 'JPY', rate: 2, date: '2027-01-01' },
    ]);
    const { id, version } = await booked();
    await db.update(trips).set({ currency: 'USD', inrRate: 0.012 }).where(eq(trips.id, id));
    const { json } = await api.get(id);
    expect(json.legs.map(({ costMinor }: { costMinor: number | null }) => costMinor)).toEqual([60, null]);
    expect(json.budget.categories.transport.totalMinor).toBe(60);
    expect((await api.list()).json[0].totalMinor).toBe(json.budget.totalMinor);
    // ₹50, not $50, and not $0.60 rounded again.
    const yen = await api.changeCurrency(id, { version, currency: 'JPY' });
    expect(yen.json.legs[0].costMinor).toBe(100);
    const entered = await saved(api.setLeg(id, { version: version + 1, ...pair(yen.json, 1), costMinor: 700 }));
    expect(entered.legs.map(({ costMinor }) => costMinor)).toEqual([100, 700]);
  });
});

describe('separating two stops', () => {
  it('review focus 3: asks before a new order drops times or costs, and drops them once agreed', async () => {
    const trip = await booked();
    const [paris, rome, london] = trip.stops.map(({ id }) => id);
    const body = { version: trip.version, stopIds: [paris, london, rome] };
    await expectAsked(trip, await api.orderStops(trip.id, body), { kind: 'dropLegs', count: 2 });
    // Rome to London stays as it is.
    const kept = await api.orderStops(trip.id, { version: trip.version, stopIds: [rome, london, paris] });
    expect(kept.json.error.details).toEqual({ kind: 'dropLegs', count: 1 });

    const { status, json } = await api.orderStops(trip.id, { ...body, confirm: true });
    expect(status).toBe(200);
    expect((json as TripView).legs.map(({ costMinor, depart }) => [costMinor, depart])).toEqual([[null, null], [null, null]]);
    expect(json.budget.categories.transport.totalMinor).toBe(0);
    // They do not come back with the old order.
    const back = await api.orderStops(trip.id, { version: json.version, stopIds: [paris, rome, london] });
    expect(back.json.legs[0]).toMatchObject({ mode: 'flight', costMinor: null });
    expect(await db.$count(tripLegs)).toBe(0);
  });

  it('does not ask about a mode alone', async () => {
    const trip = await parisAndRome(api);
    await saved(api.setLeg(trip.id, { version: 1, ...pair(trip), mode: 'car' }));
    const { status, json } = await api.orderStops(trip.id, { version: 2, stopIds: trip.stops.map(({ id }) => id).reverse() });
    expect(status).toBe(200);
    expect(json.legs[0].mode).toBe('flight');
  });

  it('review focus 3: asks before a stop is removed with them, together with its activities', async () => {
    const trip = await booked();
    const rome = trip.stops[1].id;
    await expectAsked(trip, await api.removeStop(trip.id, rome, { version: trip.version }), { kind: 'dropLegs', count: 2 });
    await db.insert(plannedActivities).values({ stopId: rome, name: 'Walk', position: 0 });
    const reply = await api.removeStop(trip.id, rome, { version: trip.version });
    expect(reply.json.error.details).toEqual({ kind: 'removeStop', activities: 1, legs: 2 });
    const { status, json } = await api.removeStop(trip.id, rome, { version: trip.version, confirm: true });
    expect(status).toBe(200);
    expect(json.legs).toEqual([expect.objectContaining({ fromStopId: trip.stops[0].id, toStopId: trip.stops[2].id, mode: 'train', costMinor: null })]);
  });

  it('a new city at the end leaves the others as they are', async () => {
    const trip = await booked();
    const { json } = await api.addStop(trip.id, { version: trip.version, cityKey: 'tokyo', nights: 0 });
    expect(json.legs.slice(0, 2)).toEqual(trip.legs);
    expect(json.legs).toHaveLength(3);
  });

  it('ignores what an older version of the app left behind when it moved stops', async () => {
    const trip = await booked();
    const [paris, rome, london] = trip.stops.map(({ id }) => id);
    await db.transaction(async (tx) => {
      for (const [position, id] of [paris, london, rome].entries()) await tx.update(stops).set({ position }).where(eq(stops.id, id));
    });
    const { json } = await api.get(trip.id);
    expect(json.budget.categories.transport.totalMinor).toBe(0);
    expect((await api.list()).json[0].totalMinor).toBe(json.budget.totalMinor);
    // The bookings are hidden but still there, so they are not deleted without a word.
    const ferry = { version: trip.version, fromStopId: paris, toStopId: london, mode: 'ferry' };
    await expectAsked(json, await api.setLeg(trip.id, ferry), { kind: 'dropLegs', count: 2 });
    const { legs } = await saved(api.setLeg(trip.id, { ...ferry, confirm: true }));
    expect(legs[0]).toMatchObject({ mode: 'ferry', costMinor: null });
  });
});

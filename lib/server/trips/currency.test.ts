import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FALLBACK_RATES } from '@/lib/data/fallbackRates';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { exchangeRates, expenses, plannedActivities, trips } from '../db/schema';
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
  await setRates({ INR: 1, USD: 0.012, JPY: 1.8, IDR: 200 });
});

type Reply = Awaited<ReturnType<TripApi['get']>>;
const errorOf = ({ status, json }: Reply) => [status, json.error.code];
const rateOf = async (id: string) => (await db.select().from(trips).where(eq(trips.id, id)))[0].inrRate;

async function setRates(perInr: Record<string, number>): Promise<void> {
  await db.delete(exchangeRates);
  const rows = Object.entries(perInr).map(([currency, rate]) => ({ currency, rate, date: '2027-01-01' }));
  await db.insert(exchangeRates).values(rows);
}

/** The same trip with every stored amount passed through `convert`. */
const withAmounts = (trip: TripView, convert: (minor: number) => number) => ({
  ...trip,
  targetMinor: trip.targetMinor === null ? null : convert(trip.targetMinor),
  stops: trip.stops.map((stop) => ({
    ...stop,
    activities: stop.activities.map((a) => ({ ...a, costMinor: a.costMinor === null ? null : convert(a.costMinor) })),
  })),
  expenses: trip.expenses.map((e) => ({ ...e, amountMinor: convert(e.amountMinor) })),
});

describe('changing the currency', () => {
  it('defect 17: converts every amount once and stores the new rate', async () => {
    const before = await fullTrip(db, api, [[0, null], [4]]);
    const { status, json: after } = await api.changeCurrency(before.id, { version: 1, currency: 'USD' });
    expect(status).toBe(200);
    expect(after).toEqual({
      ...withAmounts(before, (minor) => Math.round(minor * 0.012)),
      currency: 'USD',
      version: 2,
      budget: after.budget,
    });
    expect(after).toMatchObject({ targetMinor: 108_000, expenses: [{ amountMinor: 480 }, { amountMinor: 60_000 }] });
    expect(await rateOf(before.id)).toBe(0.012);
    // Estimates come from rupees with the new rate.
    const rupees = before.budget.categories.food.estimateMinor;
    expect(after.budget.categories.food.estimateMinor).toBe(Math.round(rupees * 0.012));
  });

  it('handles currencies without decimals', async () => {
    const before = await fullTrip(db, api, [[0], []]);
    const yen = (await api.changeCurrency(before.id, { version: 1, currency: 'JPY' })).json as TripView;
    expect(yen).toMatchObject({
      targetMinor: 162_000, // ₹90,000
      stops: [{ activities: [{ costMinor: 18 }] }, {}], // ₹10
      expenses: [{ amountMinor: 720 }, { amountMinor: 90_000 }], // ₹400, ₹50,000
    });
    const dollars = (await api.changeCurrency(before.id, { version: 2, currency: 'USD' })).json;
    expect(dollars).toMatchObject({ targetMinor: 108_000, expenses: [{ amountMinor: 480 }, { amountMinor: 60_000 }] });
  });

  it('uses the latest rates of both currencies, not the one the trip started with', async () => {
    const { id } = (await api.create({ currency: 'USD', targetMinor: 10_000 })).json;
    await setRates({ USD: 0.01, JPY: 1.5 });
    const { json } = await api.changeCurrency(id, { version: 1, currency: 'JPY' });
    expect(json.targetMinor).toBe(15_000); // $100 at 150 yen
    expect(await rateOf(id)).toBe(1.5);
  });

  it('leaves everything alone when the trip already has that currency', async () => {
    const before = await fullTrip(db, api, [[0], [1]]);
    await db.update(trips).set({ currency: 'USD', inrRate: 0.02 });
    const { json } = await api.changeCurrency(before.id, { version: 1, currency: 'USD' });
    expect(withAmounts(json, (minor) => minor)).toEqual({ ...before, currency: 'USD', version: 2, budget: json.budget });
    expect(await rateOf(before.id)).toBe(0.02);
  });

  it('leaves other trips alone', async () => {
    const other = await fullTrip(db, api, [[0], [1]]);
    const { id } = await fullTrip(db, api, [[0], [1]]);
    expect((await api.changeCurrency(id, { version: 1, currency: 'USD' })).status).toBe(200);
    expect((await api.get(other.id)).json).toEqual(other);
  });

  it('works for a trip without amounts', async () => {
    const trip = await parisAndRome(api);
    expect((await api.changeCurrency(trip.id, { version: 1, currency: 'EUR' })).json).toMatchObject({
      currency: 'EUR',
      targetMinor: null,
    });
    expect(await rateOf(trip.id)).toBe(FALLBACK_RATES.perInr.EUR);
  });

  it('leaves unknown prices unknown', async () => {
    const trip = await parisAndRome(api);
    await db.insert(plannedActivities).values({ stopId: trip.stops[0].id, name: 'a', position: 0 });
    const { json } = await api.changeCurrency(trip.id, { version: 1, currency: 'EUR' });
    expect(json.stops[0].activities[0].costMinor).toBeNull();
  });

  it('is refused without a rate, and changes nothing', async () => {
    const before = await fullTrip(db, api, [[0], [1]]);
    const shipped = vi.spyOn(FALLBACK_RATES, 'perInr', 'get').mockReturnValue({ INR: 1 });
    try {
      const reply = await api.changeCurrency(before.id, { version: 1, currency: 'EUR' });
      expect(errorOf(reply)).toEqual([503, 'RATES_UNAVAILABLE']);
    } finally {
      shipped.mockRestore();
    }
    expect((await api.get(before.id)).json).toEqual(before);
    expect(await rateOf(before.id)).toBe(1);
  });

  it('is refused when an amount would pass the limit, and changes nothing', async () => {
    const trip = await parisAndRome(api);
    await db.insert(plannedActivities).values({ stopId: trip.stops[0].id, name: 'a', position: 0, costMinor: 100 });
    await db.insert(expenses).values({ tripId: trip.id, title: 'b', category: 'misc', amountMinor: 5e9 + 1 });
    const before = (await api.get(trip.id)).json;
    const reply = await api.changeCurrency(trip.id, { version: 1, currency: 'IDR' });
    expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
    expect(reply.json.error.details.issues).toEqual([{ path: 'currency', code: 'amount_too_big' }]);
    expect((await api.get(trip.id)).json).toEqual(before);
  });

  it('refuses unknown currencies and old versions', async () => {
    const trip = await fullTrip(db, api, [[0], [1]]);
    for (const currency of ['XXX', 'usd', '', null, undefined]) {
      expect(errorOf(await api.changeCurrency(trip.id, { version: 1, currency }))).toEqual([400, 'BAD_INPUT']);
    }
    // Sent twice: the amounts are converted once.
    const replies = await Promise.all([1, 2].map(() => api.changeCurrency(trip.id, { version: 1, currency: 'USD' })));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await api.get(trip.id)).json.targetMinor).toBe(108_000);
  });
});

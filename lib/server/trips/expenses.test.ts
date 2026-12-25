import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ExpenseView, TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { expenses } from '../db/schema';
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
const hotel = { version: 1, title: 'Hotel', category: 'accommodation', amountMinor: 700_000 };
const expense = (trip: TripView, title: string): ExpenseView => trip.expenses.find((e) => e.title === title)!;

describe('adding an expense', () => {
  it('defects 1 and 5: changes only the expenses and the budget, and adds to the total', async () => {
    const before = await fullTrip(db, api, [[0, null], [4]]);
    const taxi = { title: 'Taxi 🚕', category: 'transport', amountMinor: 500_000 };
    const { status, json: after } = await api.addExpense(before.id, { version: 1, ...taxi, date: '2027-03-04' });
    expect(status).toBe(200);
    expect(after).toEqual({
      ...before,
      version: 2,
      expenses: expect.any(Array),
      budget: {
        ...before.budget,
        totalMinor: before.budget.totalMinor + 500_000,
        remainingMinor: before.budget.remainingMinor! - 500_000,
        averageDailyMinor: expect.any(Number),
        categories: {
          ...before.budget.categories,
          transport: { totalMinor: before.budget.categories.transport.totalMinor + 500_000, estimateMinor: 0 },
        },
        days: before.budget.days.map((day, i) => (i === 3 ? { ...day, totalMinor: day.totalMinor + 500_000 } : day)),
      },
    });
    expect(after.expenses).toHaveLength(3);
    expect(after.expenses).toEqual(expect.arrayContaining(before.expenses));
    expect(expense(after, 'Taxi 🚕')).toEqual({ id: expect.any(String), ...taxi, date: '2027-03-04' });
  });

  it('replaces the estimate of its category only when asked', async () => {
    const trip = await parisAndRome(api);
    const { estimateMinor } = trip.budget.categories.accommodation;
    expect(estimateMinor).toBeGreaterThan(0);

    const kept = (await api.addExpense(trip.id, hotel)).json;
    expect(kept).toMatchObject({ estimateAccommodation: true, estimateFood: true });
    expect(kept.budget.totalMinor).toBe(trip.budget.totalMinor + 700_000);
    expect((await api.addExpense(trip.id, { ...hotel, version: 2, replaceEstimate: false })).json).toMatchObject({
      estimateAccommodation: true,
    });

    const replaced = (await api.addExpense(trip.id, { ...hotel, version: 3, replaceEstimate: true })).json;
    expect(replaced).toMatchObject({ estimateAccommodation: false, estimateFood: true });
    expect(replaced.budget.categories.accommodation).toEqual({ totalMinor: 2_100_000, estimateMinor: 0 });
    expect(replaced.budget.categories.food).toEqual(trip.budget.categories.food);

    const dinner = { version: 4, title: 'Dinner', category: 'food', amountMinor: 1, replaceEstimate: true };
    expect((await api.addExpense(trip.id, dinner)).json).toMatchObject({ estimateFood: false });
  });

  it.each([
    { amountMinor: -1 },
    { amountMinor: 10.5 },
    { amountMinor: 1e12 + 1 },
    { amountMinor: '5' },
    { amountMinor: undefined },
    { title: ' ' },
    { title: 'a\nb' },
    { title: 'x'.repeat(121) },
    { category: 'hotel' },
    { category: undefined },
    { date: 'banana' },
    { date: '2027-02-29' },
    { confirm: true },
    // There is no transport estimate to replace.
    { category: 'transport', replaceEstimate: true },
  ])('refuses %j', async (body) => {
    const trip = await parisAndRome(api);
    expect(errorOf(await api.addExpense(trip.id, { ...hotel, ...body }))).toEqual([400, 'BAD_INPUT']);
    expect((await api.get(trip.id)).json).toEqual(trip);
  });

  it('accepts amounts from 0 to 10^12, and stops at 200 expenses', async () => {
    const { id } = await parisAndRome(api);
    const taxi = { title: 'Taxi', category: 'transport' as const };
    await db.insert(expenses).values(Array.from({ length: 198 }, () => ({ ...taxi, tripId: id, amountMinor: 1 })));
    expect((await api.addExpense(id, { version: 1, ...taxi, amountMinor: 0 })).status).toBe(200);
    const last = await api.addExpense(id, { version: 2, ...taxi, amountMinor: 1e12 });
    expect(last.json.budget.categories.transport.totalMinor).toBe(1e12 + 198);
    const refused = await api.addExpense(id, { version: 3, ...taxi, amountMinor: 1 });
    expect(errorOf(refused)).toEqual([409, 'LIMIT_REACHED']);
    expect(refused.json.error.details).toEqual({ max: 200 });
  });
});

describe('changing an expense', () => {
  it.each([
    { title: 'Lunch' },
    { amountMinor: 0 },
    { category: 'misc' },
    { date: '2027-03-05' },
    { date: null },
  ])('defect 1: %j changes nothing else', async (body) => {
    const before = await fullTrip(db, api, [[0], [1]]);
    const dinner = expense(before, 'Dinner');
    const { status, json: after } = await api.updateExpense(before.id, dinner.id, { version: 1, ...body });
    expect(status).toBe(200);
    const byId = (trip: TripView) => Object.fromEntries(trip.expenses.map((e) => [e.id, e]));
    expect(byId(after)).toEqual({ ...byId(before), [dinner.id]: { ...dinner, ...body } });
    expect(after).toEqual({ ...before, version: 2, expenses: after.expenses, budget: after.budget });
    const difference = 'amountMinor' in body ? dinner.amountMinor : 0;
    expect(after.budget.totalMinor).toBe(before.budget.totalMinor - difference);
  });

  it('can replace the estimate of the category it has or gets', async () => {
    const trip = await fullTrip(db, api, [[], [0]]);
    const flight = expense(trip, 'Flight');
    const replace = { version: 1, replaceEstimate: true };
    expect(errorOf(await api.updateExpense(trip.id, flight.id, replace))).toEqual([400, 'BAD_INPUT']);
    const { json } = await api.updateExpense(trip.id, flight.id, { ...replace, category: 'accommodation' });
    expect(json).toMatchObject({ estimateAccommodation: false, estimateFood: true });
    expect((await api.updateExpense(trip.id, expense(trip, 'Dinner').id, { ...replace, version: 2 })).json).toMatchObject({
      estimateFood: false,
    });
  });

  it.each([{ amountMinor: -1 }, { amountMinor: 0.1 }, { amountMinor: 1e12 + 1 }, { amountMinor: null }, { title: '' }])(
    'refuses %j',
    async (body) => {
      const trip = await fullTrip(db, api, [[], [0]]);
      const reply = await api.updateExpense(trip.id, trip.expenses[0].id, { version: 1, ...body });
      expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
      expect((await api.get(trip.id)).json).toEqual(trip);
    },
  );
});

it('deletes one expense and leaves the estimates as they are', async () => {
  const trip = await parisAndRome(api);
  const added = (await api.addExpense(trip.id, { ...hotel, replaceEstimate: true })).json as TripView;
  const { json } = await api.removeExpense(trip.id, added.expenses[0].id, { version: 2 });
  expect(json).toMatchObject({ version: 3, expenses: [], estimateAccommodation: false });
  expect(json.budget.categories.accommodation.totalMinor).toBe(0);
});

it('switches each estimate on its own', async () => {
  const trip = await fullTrip(db, api, [[0], [1]]);
  const noFood = (await api.updateEstimates(trip.id, { version: 1, food: false })).json as TripView;
  expect(noFood).toEqual({ ...trip, version: 2, estimateFood: false, budget: noFood.budget });
  expect(noFood.budget.totalMinor).toBe(trip.budget.totalMinor - trip.budget.categories.food.estimateMinor);
  const neither = (await api.updateEstimates(trip.id, { version: 2, accommodation: false })).json;
  expect(neither).toMatchObject({ estimateFood: false, estimateAccommodation: false });
  const both = (await api.updateEstimates(trip.id, { version: 3, accommodation: true, food: true })).json;
  expect(both).toEqual({ ...trip, version: 4 });
  expect((await api.updateEstimates(trip.id, { version: 4 })).json).toEqual({ ...trip, version: 5 });
  for (const body of [{ food: null }, { transport: false }, { estimateFood: false }]) {
    expect(errorOf(await api.updateEstimates(trip.id, { version: 5, ...body }))).toEqual([400, 'BAD_INPUT']);
  }
});

it('gives 404 for an expense of another trip, and refuses old versions', async () => {
  const trip = await fullTrip(db, api, [[0], []]);
  const other = await fullTrip(db, api, [[0], []]);
  for (const id of [other.expenses[0].id, randomUUID(), 'abc']) {
    expect((await api.updateExpense(trip.id, id, { version: 1, title: 'x' })).status).toBe(404);
    expect((await api.removeExpense(trip.id, id, { version: 1 })).status).toBe(404);
  }
  const [{ id }] = trip.expenses;
  const replies = await Promise.all([
    api.addExpense(trip.id, { ...hotel, version: 9 }),
    api.updateExpense(trip.id, id, { version: 9, title: 'x' }),
    api.removeExpense(trip.id, id, { version: 9 }),
    api.updateEstimates(trip.id, { version: 9, food: false }),
  ]);
  for (const reply of replies) {
    expect(errorOf(reply)).toEqual([409, 'STALE_VERSION']);
    expect(reply.json.error.details.trip).toEqual(trip);
  }
  expect((await api.get(other.id)).json).toEqual(other);
});

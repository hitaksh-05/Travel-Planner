import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect } from 'vitest';
import { DELETE as removeActivity, PATCH as updateActivity } from '@/app/api/v1/trips/[id]/activities/[activityId]/route';
import { PUT as dismissFinding } from '@/app/api/v1/trips/[id]/check/dismissed/route';
import { GET as getCheck } from '@/app/api/v1/trips/[id]/check/route';
import { POST as changeCurrency } from '@/app/api/v1/trips/[id]/currency/route';
import { PUT as setLeg } from '@/app/api/v1/trips/[id]/legs/route';
import { PATCH as updateEstimates } from '@/app/api/v1/trips/[id]/estimates/route';
import { DELETE as removeExpense, PATCH as updateExpense } from '@/app/api/v1/trips/[id]/expenses/[expenseId]/route';
import { POST as addExpense } from '@/app/api/v1/trips/[id]/expenses/route';
import { POST as addActivity } from '@/app/api/v1/trips/[id]/stops/[stopId]/activities/route';
import { PUT as orderActivities } from '@/app/api/v1/trips/[id]/stops/[stopId]/activity-order/route';
import { PUT as orderStops } from '@/app/api/v1/trips/[id]/stops/order/route';
import { DELETE as removeStop, PATCH as updateStop } from '@/app/api/v1/trips/[id]/stops/[stopId]/route';
import { POST as addStop } from '@/app/api/v1/trips/[id]/stops/route';
import { DELETE as deleteTrip, GET as getTrip, PATCH as updateTrip } from '@/app/api/v1/trips/[id]/route';
import { GET as listTrips, POST as createTrip } from '@/app/api/v1/trips/route';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { expenses, plannedActivities, trips, users } from '../db/schema';
import { callRoute } from '../testing';

/** Only for tests. Every trip route, called as one person. */
export function tripApi(user?: string) {
  return {
    list: (query?: Record<string, string>) => callRoute(listTrips, { user, query }),
    create: (body: object) =>
      callRoute(createTrip, {
        user,
        body: { title: 'Trip', startDate: '2027-03-01', endDate: '2027-03-10', clientToken: randomUUID(), ...body },
      }),
    get: (id: string) => callRoute(getTrip, { user, params: { id } }),
    update: (id: string, body: object) => callRoute(updateTrip, { user, method: 'PATCH', params: { id }, body }),
    remove: (id: string, body: object) => callRoute(deleteTrip, { user, method: 'DELETE', params: { id }, body }),
    addStop: (id: string, body: object) => callRoute(addStop, { user, params: { id }, body }),
    updateStop: (id: string, stopId: string, body: object) =>
      callRoute(updateStop, { user, method: 'PATCH', params: { id, stopId }, body }),
    removeStop: (id: string, stopId: string, body: object) =>
      callRoute(removeStop, { user, method: 'DELETE', params: { id, stopId }, body }),
    orderStops: (id: string, body: object) =>
      callRoute(orderStops, { user, method: 'PUT', params: { id }, body }),
    setLeg: (id: string, body: object) => callRoute(setLeg, { user, method: 'PUT', params: { id }, body }),
    addActivity: (id: string, stopId: string, body: object) =>
      callRoute(addActivity, { user, params: { id, stopId }, body }),
    updateActivity: (id: string, activityId: string, body: object) =>
      callRoute(updateActivity, { user, method: 'PATCH', params: { id, activityId }, body }),
    removeActivity: (id: string, activityId: string, body: object) =>
      callRoute(removeActivity, { user, method: 'DELETE', params: { id, activityId }, body }),
    orderActivities: (id: string, stopId: string, body: object) =>
      callRoute(orderActivities, { user, method: 'PUT', params: { id, stopId }, body }),
    addExpense: (id: string, body: object) => callRoute(addExpense, { user, params: { id }, body }),
    updateExpense: (id: string, expenseId: string, body: object) =>
      callRoute(updateExpense, { user, method: 'PATCH', params: { id, expenseId }, body }),
    removeExpense: (id: string, expenseId: string, body: object) =>
      callRoute(removeExpense, { user, method: 'DELETE', params: { id, expenseId }, body }),
    updateEstimates: (id: string, body: object) =>
      callRoute(updateEstimates, { user, method: 'PATCH', params: { id }, body }),
    check: (id: string) => callRoute(getCheck, { user, params: { id } }),
    dismissFinding: (id: string, body: object) =>
      callRoute(dismissFinding, { user, method: 'PUT', params: { id }, body }),
    changeCurrency: (id: string, body: object) => callRoute(changeCurrency, { user, params: { id }, body }),
  };
}
export type TripApi = ReturnType<typeof tripApi>;

export async function addUsers(db: Db): Promise<[string, string]> {
  const rows = await db
    .insert(users)
    .values([
      { name: 'Ana', email: 'ana@example.test' },
      { name: 'Ben', email: 'ben@example.test', currency: 'USD' },
    ])
    .returning();
  return [rows[0].id, rows[1].id];
}

/** Mar 1-10 (9 nights): Paris 3 nights, Rome 4, 2 unplanned. */
export async function parisAndRome(api: TripApi): Promise<TripView> {
  const { status, json } = await api.create({
    title: 'Paris and Rome',
    stops: [
      { cityKey: 'paris', nights: 3 },
      { cityKey: 'rome', nights: 4 },
    ],
  });
  expect(status).toBe(200);
  return json;
}

/** `parisAndRome` with something in every field, and with activities on each of the given days of each stop. */
export async function fullTrip(db: Db, api: TripApi, days: (number | null)[][]): Promise<TripView> {
  const { id, stops } = await parisAndRome(api);
  await db
    .update(trips)
    .set({ note: 'Pack light', coverUrl: 'https://img.example/a.jpg', travellers: 2, targetMinor: 9_000_000 })
    .where(eq(trips.id, id));
  await db.insert(plannedActivities).values(
    days.flatMap((offsets, i) =>
      offsets.map((dayOffset, position) => ({
        stopId: stops[i].id,
        name: `${stops[i].city.name} ${position}`,
        dayOffset,
        position,
        startTime: position === 0 ? '09:30' : null,
        costMinor: 1_000,
        note: 'mine',
      })),
    ),
  );
  await db.insert(expenses).values([
    { tripId: id, title: 'Flight', category: 'transport', amountMinor: 5_000_000 },
    { tripId: id, title: 'Dinner', category: 'food', amountMinor: 40_000, date: '2027-03-02' },
  ]);
  return (await api.get(id)).json;
}

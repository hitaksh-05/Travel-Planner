import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect } from 'vitest';
import { DELETE as removeActivity, PATCH as updateActivity } from '@/app/api/v1/trips/[id]/activities/[activityId]/route';
import { POST as ask } from '@/app/api/v1/trips/[id]/assistant/route';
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
import { POST as addIdea } from '@/app/api/v1/trips/[id]/ideas/[ideaId]/add/route';
import { DELETE as removeIdea } from '@/app/api/v1/trips/[id]/ideas/[ideaId]/route';
import { PUT as vote } from '@/app/api/v1/trips/[id]/ideas/[ideaId]/vote/route';
import { GET as getIdeas, POST as suggest } from '@/app/api/v1/trips/[id]/ideas/route';
import { DELETE as withdraw } from '@/app/api/v1/trips/[id]/invites/[inviteId]/route';
import { POST as invite } from '@/app/api/v1/trips/[id]/invites/route';
import { DELETE as removeMember, PATCH as changeRole } from '@/app/api/v1/trips/[id]/members/[userId]/route';
import { GET as getMembers, POST as addFriend } from '@/app/api/v1/trips/[id]/members/route';
import { DELETE as removeMyExpense } from '@/app/api/v1/trips/[id]/my-budget/expenses/[expenseId]/route';
import { POST as addMyExpense } from '@/app/api/v1/trips/[id]/my-budget/expenses/route';
import { GET as getMyBudget, PUT as setMyTarget } from '@/app/api/v1/trips/[id]/my-budget/route';
import { DELETE as removeCost, PATCH as changeCost } from '@/app/api/v1/trips/[id]/split/expenses/[expenseId]/route';
import { POST as addCost } from '@/app/api/v1/trips/[id]/split/expenses/route';
import { DELETE as unpay } from '@/app/api/v1/trips/[id]/split/payments/[paymentId]/route';
import { POST as pay } from '@/app/api/v1/trips/[id]/split/payments/route';
import { GET as getSplit } from '@/app/api/v1/trips/[id]/split/route';
import { POST as publish } from '@/app/api/v1/trips/[id]/publish/route';
import { POST as unpublish } from '@/app/api/v1/trips/[id]/unpublish/route';
import { POST as join } from '@/app/api/v1/invites/join/route';
import { POST as preview } from '@/app/api/v1/invites/preview/route';
import { DELETE as deleteTrip, GET as getTrip, PATCH as updateTrip } from '@/app/api/v1/trips/[id]/route';
import { GET as listTrips, POST as createTrip } from '@/app/api/v1/trips/route';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { fairApi } from '../fair/testApi';
import { expenses, plannedActivities, tripMembers, trips, users } from '../db/schema';
import { callRoute } from '../testing';

/** Only for tests. Every trip route, called as one person. */
export function tripApi(user?: string) {
  return {
    fair: fairApi(user),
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
    ask: (id: string, question: string, more: object = {}, address?: string, language?: string) =>
      callRoute(ask, { user, params: { id }, body: { question, earlier: [], ...more }, address, language }),
    dismissFinding: (id: string, body: object) =>
      callRoute(dismissFinding, { user, method: 'PUT', params: { id }, body }),
    changeCurrency: (id: string, body: object) => callRoute(changeCurrency, { user, params: { id }, body }),
    publish: (id: string, body: object) => callRoute(publish, { user, params: { id }, body }),
    unpublish: (id: string, body: object) => callRoute(unpublish, { user, params: { id }, body }),
    members: (id: string) => callRoute(getMembers, { user, params: { id } }),
    changeRole: (id: string, userId: string, role: string) =>
      callRoute(changeRole, { user, method: 'PATCH', params: { id, userId }, body: { role } }),
    removeMember: (id: string, userId: string) =>
      callRoute(removeMember, { user, method: 'DELETE', params: { id, userId } }),
    addFriend: (id: string, userId: string, role = 'editor') =>
      callRoute(addFriend, { user, params: { id }, body: { userId, role } }),
    invite: (id: string, body: object) => callRoute(invite, { user, params: { id }, body }),
    withdraw: (id: string, inviteId: string) =>
      callRoute(withdraw, { user, method: 'DELETE', params: { id, inviteId } }),
    preview: (token: string) => callRoute(preview, { user, body: { token } }),
    join: (token: string) => callRoute(join, { user, body: { token } }),
    ideas: (id: string) => callRoute(getIdeas, { user, params: { id } }),
    suggest: (id: string, body: object) => callRoute(suggest, { user, params: { id }, body }),
    vote: (id: string, ideaId: string, choice: string | null) =>
      callRoute(vote, { user, method: 'PUT', params: { id, ideaId }, body: { vote: choice } }),
    removeIdea: (id: string, ideaId: string) =>
      callRoute(removeIdea, { user, method: 'DELETE', params: { id, ideaId } }),
    addIdea: (id: string, ideaId: string, body: object) => callRoute(addIdea, { user, params: { id, ideaId }, body }),
    myBudget: (id: string) => callRoute(getMyBudget, { user, params: { id } }),
    setMyTarget: (id: string, body: object) =>
      callRoute(setMyTarget, { user, method: 'PUT', params: { id }, body: { currency: 'INR', ...body } }),
    addMyExpense: (id: string, body: object) =>
      callRoute(addMyExpense, { user, params: { id }, body: { currency: 'INR', ...body } }),
    removeMyExpense: (id: string, expenseId: string) =>
      callRoute(removeMyExpense, { user, method: 'DELETE', params: { id, expenseId } }),
    split: (id: string) => callRoute(getSplit, { user, params: { id } }),
    addCost: (id: string, body: object) => callRoute(addCost, { user, params: { id }, body }),
    changeCost: (id: string, expenseId: string, body: object) =>
      callRoute(changeCost, { user, method: 'PATCH', params: { id, expenseId }, body }),
    removeCost: (id: string, expenseId: string, body: object) =>
      callRoute(removeCost, { user, method: 'DELETE', params: { id, expenseId }, body }),
    pay: (id: string, body: object) => callRoute(pay, { user, params: { id }, body }),
    unpay: (id: string, paymentId: string) => callRoute(unpay, { user, method: 'DELETE', params: { id, paymentId } }),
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

export const PEOPLE = ['owner', 'editor', 'viewer', 'removed', 'stranger'] as const;
export type Person = (typeof PEOPLE)[number];

/** `fullTrip` with a group: someone in each role, another viewer, someone who was removed, and someone who never was on it. */
export async function groupTrip(db: Db) {
  const rows = await db
    .insert(users)
    .values([...PEOPLE, 'other' as const].map((name) => ({ name, email: `${name}-${randomUUID()}@example.test`, emailVerified: true })))
    .returning();
  const ids = Object.fromEntries(rows.map(({ name, id }) => [name, id])) as Record<Person | 'other', string>;
  const as = Object.fromEntries(rows.map(({ name, id }) => [name, tripApi(id)])) as Record<Person | 'other', TripApi>;
  const { id } = await fullTrip(db, as.owner, [[0, 0, null], [1]]);
  await db.insert(tripMembers).values([
    { tripId: id, userId: ids.editor, role: 'editor' },
    { tripId: id, userId: ids.viewer, role: 'viewer' },
    { tripId: id, userId: ids.other, role: 'viewer' },
    { tripId: id, userId: ids.removed, role: 'editor' },
  ]);
  expect((await as.owner.removeMember(id, ids.removed)).status).toBe(200);
  return { trip: (await as.owner.get(id)).json as TripView, ids, as };
}

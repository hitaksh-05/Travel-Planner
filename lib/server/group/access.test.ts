import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TripRole } from '@/lib/domain/types';
import { startStub, type Stub } from '../assistant/stubProvider';
import type { Db } from '../db/client';
import { friendships } from '../db/schema';
import { testDb } from '../testing';
import { groupTrip, PEOPLE, tripApi, type TripApi } from '../trips/testTrips';

let db: Db;
let reset: () => Promise<void>;
let stub: Stub;
beforeAll(async () => {
  ({ db, reset } = await testDb());
  stub = await startStub();
  stub.use();
  stub.answerWith('{"kind":"answer","answer":"Yes."}');
});
beforeEach(() => reset());
afterAll(() => {
  stub.forget();
  stub.stop();
});

type Group = Awaited<ReturnType<typeof groupTrip>>;
/** What a trip needs for every route to have something to work on. */
async function setUp() {
  const group = await groupTrip(db);
  const { trip, as } = group;
  await db.insert(friendships).values([
    { userId: group.ids.owner, friendId: group.ids.removed },
    { userId: group.ids.removed, friendId: group.ids.owner },
  ]);
  const suggestion = await as.owner.suggest(trip.id, { cityKey: 'tokyo' });
  const invited = await as.owner.invite(trip.id, { role: 'viewer' });
  // The viewer and the editor each owe the owner 5, and the editor has paid 1 of it back.
  const people = [group.ids.owner, group.ids.editor, group.ids.viewer];
  await as.owner.addCost(trip.id, { ...shared(group.ids.owner, people), amountMinor: 15 });
  const paid = await as.owner.pay(trip.id, {
    clientToken: randomUUID(),
    fromId: group.ids.editor,
    toId: group.ids.owner,
    amountMinor: 1,
    currency: 'INR',
    fromMinor: -5,
    toMinor: 10,
  });
  return {
    ...group,
    ideaId: suggestion.json[0].id as string,
    inviteId: invited.json.group.invites[0].id as string,
    costId: paid.json.expenses[0].id as string,
    paymentId: paid.json.payments[0].id as string,
  };
}
type Made = Group & { ideaId: string; inviteId: string; costId: string; paymentId: string };
const shared = (paidBy: string, personIds: string[]) => ({ clientToken: randomUUID(), ...taxi(paidBy, personIds) });
const taxi = (paidBy: string, personIds: string[]) => ({
  title: 'Taxi',
  amountMinor: 5,
  currency: 'INR',
  paidBy,
  split: { kind: 'equal', personIds },
});

type Call = (api: TripApi, made: Made) => ReturnType<TripApi['get']>;
const ALL: TripRole[] = ['owner', 'editor', 'viewer'];
const EDIT: TripRole[] = ['owner', 'editor'];
const OWN: TripRole[] = ['owner'];

/** Every route below `trips/[id]`: who may use it, and a request that works. */
const ROUTES: Record<string, [TripRole[], Call]> = {
  'GET ': [ALL, (api, { trip }) => api.get(trip.id)],
  'PATCH ': [EDIT, (api, { trip }) => api.update(trip.id, { version: trip.version, title: 'Changed' })],
  'DELETE ': [OWN, (api, { trip }) => api.remove(trip.id, { version: trip.version })],
  'GET check': [ALL, (api, { trip }) => api.check(trip.id)],
  'PUT check/dismissed': [
    EDIT,
    async (api, { trip, as }) => {
      const { json } = await as.owner.check(trip.id);
      return api.dismissFinding(trip.id, { version: trip.version, key: json.findings[0].key, dismissed: true });
    },
  ],
  'POST assistant': [ALL, (api, { trip }) => api.ask(trip.id, 'Is this too much?')],
  'POST currency': [EDIT, (api, { trip }) => api.changeCurrency(trip.id, { version: trip.version, currency: 'EUR' })],
  'PATCH estimates': [EDIT, (api, { trip }) => api.updateEstimates(trip.id, { version: trip.version, food: false })],
  'POST expenses': [
    EDIT,
    (api, { trip }) => api.addExpense(trip.id, { version: trip.version, title: 'Bus', category: 'transport', amountMinor: 5 }),
  ],
  'PATCH expenses/[expenseId]': [
    EDIT,
    (api, { trip }) => api.updateExpense(trip.id, trip.expenses[0].id, { version: trip.version, amountMinor: 5 }),
  ],
  'DELETE expenses/[expenseId]': [
    EDIT,
    (api, { trip }) => api.removeExpense(trip.id, trip.expenses[0].id, { version: trip.version }),
  ],
  'PUT legs': [
    EDIT,
    (api, { trip }) =>
      api.setLeg(trip.id, { version: trip.version, fromStopId: trip.stops[0].id, toStopId: trip.stops[1].id, mode: 'bus' }),
  ],
  'POST publish': [OWN, (api, { trip }) => api.publish(trip.id, { version: trip.version })],
  'POST unpublish': [OWN, (api, { trip }) => api.unpublish(trip.id, { version: trip.version })],
  'POST stops': [
    EDIT,
    (api, { trip }) => api.addStop(trip.id, { version: trip.version, cityKey: 'tokyo', nights: 1 }),
  ],
  'PUT stops/order': [
    EDIT,
    (api, { trip }) => api.orderStops(trip.id, { version: trip.version, stopIds: trip.stops.map(({ id }) => id).reverse() }),
  ],
  'PATCH stops/[stopId]': [
    EDIT,
    (api, { trip }) => api.updateStop(trip.id, trip.stops[1].id, { version: trip.version, nights: 5 }),
  ],
  'DELETE stops/[stopId]': [
    EDIT,
    (api, { trip }) => api.removeStop(trip.id, trip.stops[1].id, { version: trip.version, confirm: true }),
  ],
  'POST stops/[stopId]/activities': [
    EDIT,
    (api, { trip }) => api.addActivity(trip.id, trip.stops[0].id, { version: trip.version, name: 'Walk', dayOffset: 0 }),
  ],
  'PUT stops/[stopId]/activity-order': [
    EDIT,
    (api, { trip }) => {
      const [stop] = trip.stops;
      const activityIds = stop.activities.filter((each) => each.dayOffset === 0 && !each.startTime).map(({ id }) => id);
      return api.orderActivities(trip.id, stop.id, { version: trip.version, dayOffset: 0, activityIds });
    },
  ],
  'PATCH activities/[activityId]': [
    EDIT,
    (api, { trip }) => api.updateActivity(trip.id, trip.stops[0].activities[0].id, { version: trip.version, note: 'x' }),
  ],
  'DELETE activities/[activityId]': [
    EDIT,
    (api, { trip }) => api.removeActivity(trip.id, trip.stops[0].activities[0].id, { version: trip.version }),
  ],
  'GET members': [ALL, (api, { trip }) => api.members(trip.id)],
  // The owner's friend, who is not on the trip.
  'POST members': [OWN, (api, { trip, ids }) => api.addFriend(trip.id, ids.removed)],
  'PATCH members/[userId]': [OWN, (api, { trip, ids }) => api.changeRole(trip.id, ids.viewer, 'editor')],
  // Someone other than the callers: leaving is a different matter.
  'DELETE members/[userId]': [OWN, (api, { trip, ids }) => api.removeMember(trip.id, ids.other)],
  'POST invites': [OWN, (api, { trip }) => api.invite(trip.id, { role: 'editor' })],
  'DELETE invites/[inviteId]': [OWN, (api, { trip, inviteId }) => api.withdraw(trip.id, inviteId)],
  'GET ideas': [ALL, (api, { trip }) => api.ideas(trip.id)],
  'POST ideas': [ALL, (api, { trip }) => api.suggest(trip.id, { cityKey: 'rome', name: 'Gelato' })],
  'DELETE ideas/[ideaId]': [EDIT, (api, { trip, ideaId }) => api.removeIdea(trip.id, ideaId)],
  'PUT ideas/[ideaId]/vote': [ALL, (api, { trip, ideaId }) => api.vote(trip.id, ideaId, 'no')],
  'POST ideas/[ideaId]/add': [
    EDIT,
    (api, { trip, ideaId }) => api.addIdea(trip.id, ideaId, { version: trip.version, nights: 1 }),
  ],
  'GET my-budget': [ALL, (api, { trip }) => api.myBudget(trip.id)],
  'PUT my-budget': [ALL, (api, { trip }) => api.setMyTarget(trip.id, { targetMinor: 5 })],
  'POST my-budget/expenses': [ALL, (api, { trip }) => api.addMyExpense(trip.id, { title: 'Hat', amountMinor: 5 })],
  'DELETE my-budget/expenses/[expenseId]': [
    ALL,
    async (api, { trip }) => {
      const added = await api.addMyExpense(trip.id, { title: 'Hat', amountMinor: 5 });
      return api.removeMyExpense(trip.id, added.json.expenses?.[0].id ?? trip.id);
    },
  ],
  'GET fair': [ALL, (api, { trip }) => api.fair.view(trip.id)],
  'PUT fair/basics': [EDIT, (api, { trip }) => api.fair.basics(trip.id, { startKey: 'jaipur', days: 3 })],
  'PUT fair/mine': [ALL, (api, { trip }) => api.fair.answer(trip.id, { budgetMinor: 5, currency: 'INR', wishes: [] })],
  'DELETE fair/mine': [ALL, (api, { trip }) => api.fair.forget(trip.id)],
  'POST fair/rounds': [
    ALL,
    async (api, { trip, as }) => {
      await as.owner.fair.basics(trip.id, { startKey: 'jaipur', days: 3 });
      for (const person of [as.owner, as.editor, as.viewer]) {
        await person.fair.answer(trip.id, { budgetMinor: 1_000_000, currency: 'INR', wishes: [] });
      }
      return api.fair.suggest(trip.id);
    },
  ],
  'GET split': [ALL, (api, { trip }) => api.split(trip.id)],
  'POST split/expenses': [ALL, (api, { trip, ids }) => api.addCost(trip.id, shared(ids.owner, [ids.viewer]))],
  // The owner added it: others may change it only if they can edit the trip.
  'PATCH split/expenses/[expenseId]': [
    EDIT,
    (api, { trip, ids, costId }) => api.changeCost(trip.id, costId, { ...taxi(ids.owner, [ids.viewer]), version: 1 }),
  ],
  'DELETE split/expenses/[expenseId]': [EDIT, (api, { trip, costId }) => api.removeCost(trip.id, costId, { version: 1 })],
  // Everyone can record what they paid themselves, and here the viewer owes the owner.
  'POST split/payments': [
    ALL,
    (api, { trip, ids }) =>
      api.pay(trip.id, { clientToken: randomUUID(), fromId: ids.viewer, toId: ids.owner, amountMinor: 5, currency: 'INR', fromMinor: -5, toMinor: 9 }),
  ],
  'DELETE split/payments/[paymentId]': [EDIT, (api, { trip, paymentId }) => api.unpay(trip.id, paymentId)],
};

it('covers every route of a trip that there is', () => {
  const root = join(process.cwd(), 'app/api/v1/trips/[id]');
  const found = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('route.ts'))
    .flatMap((file) =>
      [...readFileSync(join(root, file), 'utf8').matchAll(/^export const (\w+) = route/gm)].map(
        ([, method]) => `${method} ${file.replace(/\/?route\.ts$/, '')}`,
      ),
    );
  expect(Object.keys(ROUTES).sort()).toEqual(found.sort());
});

describe.each(Object.entries(ROUTES))('%s', (_, [allowed, call]) => {
  it(`is for ${allowed.join(', ')} only`, async () => {
    const made = await setUp();
    const { trip, as } = made;
    const everything = async () =>
      JSON.stringify([
        (await as.owner.get(trip.id)).json,
        (await as.owner.members(trip.id)).json,
        (await as.owner.ideas(trip.id)).json,
        (await as.owner.split(trip.id)).json,
      ]);
    const before = await everything();
    const answers: Record<string, number> = { nobody: (await call(tripApi(), made)).status };
    for (const person of PEOPLE) {
      if ((allowed as string[]).includes(person)) continue;
      const reply = await call(as[person], made);
      answers[person] = reply.status;
      // A refusal carries nothing about the trip.
      expect(reply.json).toEqual({ error: { code: expect.any(String), ref: expect.any(String) } });
    }
    const refused = { editor: 403, viewer: 403, removed: 404, stranger: 404, nobody: 401 };
    expect(answers).toEqual(Object.fromEntries(Object.entries(refused).filter(([who]) => !(allowed as string[]).includes(who))));
    expect(await everything()).toBe(before);

    for (const role of allowed) {
      const fresh = await setUp();
      expect([role, (await call(fresh.as[role], fresh)).status]).toEqual([role, 200]);
    }
  });
});

it('a trip looks the same to those who are not on it as one that does not exist', async () => {
  const { trip, as } = await setUp();
  const without = ({ error }: { error: { ref: string } }) => ({ ...error, ref: '' });
  for (const person of ['removed', 'stranger'] as const) {
    const real = await as[person].get(trip.id);
    const invented = await as[person].get('6a6fb1f4-9d1c-4f0a-9d53-0d5bb0f0f0f0');
    expect(without(real.json)).toEqual(without(invented.json));
    expect((await as[person].list()).json).toEqual([]);
  }
});

it('items of another trip cannot be reached through one’s own', async () => {
  const mine = await setUp();
  const other = await setUp();
  const { owner } = mine.as;
  const { version, id } = mine.trip;
  const replies = await Promise.all([
    owner.removeIdea(id, other.ideaId),
    owner.vote(id, other.ideaId, 'yes'),
    owner.addIdea(id, other.ideaId, { version, nights: 1 }),
    owner.removeMember(id, other.ids.viewer),
    owner.changeRole(id, other.ids.viewer, 'editor'),
    owner.removeExpense(id, other.trip.expenses[0].id, { version }),
    owner.updateStop(id, other.trip.stops[0].id, { version, nights: 1 }),
  ]);
  expect(replies.map(({ status }) => status)).toEqual(Array(7).fill(404));
  await owner.withdraw(id, other.inviteId);
  expect((await other.as.owner.members(other.trip.id)).json.invites).toHaveLength(1);
});

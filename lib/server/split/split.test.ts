import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SplitView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { splitExpenses, splitShares, users } from '../db/schema';
import { testDb } from '../testing';
import { groupTrip, tripApi } from '../trips/testTrips';

let db: Db;
let reset: () => Promise<void>;
type Group = Awaited<ReturnType<typeof groupTrip>>;
let g: Group;
let id: string;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  g = await groupTrip(db);
  id = g.trip.id;
});

type Who = 'owner' | 'editor' | 'viewer' | 'other';
const equal = (...people: Who[]) => ({ kind: 'equal', personIds: people.map((who) => g.ids[who]) });
const exact = (shares: Partial<Record<Who, number>>) => ({
  kind: 'exact',
  shares: Object.entries(shares).map(([who, shareMinor]) => ({ personId: g.ids[who as Who], shareMinor })),
});
const dinner = (more: object = {}) => ({ clientToken: randomUUID(), ...fields(more) });
/** What a cost says, also in a change to it. */
const fields = (more: object = {}) => ({
  title: 'Dinner',
  amountMinor: 1_000,
  currency: 'INR',
  paidBy: g.ids.owner,
  split: equal('owner', 'editor', 'viewer'),
  ...more,
});
async function add(more: object = {}, who: Who = 'owner'): Promise<SplitView> {
  const { status, json } = await g.as[who].addCost(id, dinner(more));
  expect([status, json.error]).toEqual([200, undefined]);
  return json;
}
const view = async (who: Who = 'owner'): Promise<SplitView> => (await g.as[who].split(id)).json;
const owed = (split: SplitView, currency = 'INR') =>
  Object.fromEntries(
    (split.balances.find((each) => each.currency === currency)?.balances ?? []).map(({ personId, minor }) => [
      Object.entries(g.ids).find(([, value]) => value === personId)![0],
      minor,
    ]),
  );
/** Records the payment the app suggests from one person to another, as the screen would. */
function pay(split: SplitView, who: Who, from: Who, to: Who, more: object = {}) {
  const { currency, balances } = split.balances[0];
  const of = (person: Who) => balances.find((each) => each.personId === g.ids[person])?.minor ?? 0;
  const amountMinor = split.balances[0].payments.find((p) => p.fromId === g.ids[from] && p.toId === g.ids[to])?.amountMinor ?? 1;
  return g.as[who].pay(id, {
    clientToken: randomUUID(),
    fromId: g.ids[from],
    toId: g.ids[to],
    amountMinor,
    currency,
    fromMinor: of(from),
    toMinor: of(to),
    ...more,
  });
}
type Reply = { status: number; json: { error?: { code: string; details?: unknown } } };
const errorOf = ({ status, json }: Reply) => [status, json.error?.code];

describe('adding a shared cost', () => {
  it('shares it equally to the last unit, and changes nothing about the plan or its budget', async () => {
    const split = await add();
    expect(split.expenses[0]).toMatchObject({ title: 'Dinner', amountMinor: 1_000, currency: 'INR', equal: true, version: 1 });
    const shares = split.expenses[0].shares.map((each) => each.shareMinor);
    expect(shares.sort()).toEqual([333, 333, 334]);
    expect(Object.values(owed(split)).reduce((a, b) => a + b, 0)).toBe(0);
    expect(split.balances[0].payments).toHaveLength(2);
    expect((await g.as.owner.get(id)).json).toEqual(g.trip);
  });

  it('takes exact amounts that add up, and keeps each currency apart', async () => {
    await add({ split: exact({ owner: 100, editor: 900 }) });
    const split = await add({ currency: 'JPY', amountMinor: 500, paidBy: g.ids.editor, split: exact({ owner: 500 }) });
    expect(owed(split)).toEqual({ owner: 900, editor: -900 });
    expect(owed(split, 'JPY')).toEqual({ owner: -500, editor: 500 });
    // Changing the currency of the trip converts the plan, never what people owe each other.
    expect((await g.as.owner.changeCurrency(id, { version: g.trip.version, currency: 'EUR' })).status).toBe(200);
    expect((await view()).balances).toEqual(split.balances);
  });

  it.each<[string, () => object]>([
    ['amounts that fall short', () => ({ split: exact({ owner: 999 }) })],
    ['amounts that are too much', () => ({ split: exact({ owner: 1_000, editor: 1 }) })],
    ['a negative amount for one person', () => ({ split: exact({ owner: 1_001, editor: -1 }) })],
    ['nothing', () => ({ amountMinor: 0 })],
    ['a fraction', () => ({ amountMinor: 1.5 })],
    ['too much', () => ({ amountMinor: 1e12 + 1 })],
    ['an unknown currency', () => ({ currency: 'XXX' })],
    ['nobody', () => ({ split: equal() })],
    ['someone twice', () => ({ split: equal('owner', 'owner') })],
    ['an empty title', () => ({ title: ' ' })],
    ['someone who never was on the trip', () => ({ paidBy: g.ids.stranger })],
    ['a share for someone who was removed', () => ({ split: { kind: 'equal', personIds: [g.ids.removed] } })],
    ['an unknown field', () => ({ addedBy: g.ids.owner })],
  ])('refuses %s', async (_, more) => {
    expect(errorOf(await g.as.owner.addCost(id, dinner(more())))).toEqual([400, 'BAD_INPUT']);
    expect((await view()).expenses).toEqual([]);
  });

  it('adds it once when the same one is sent twice, even at the same moment', async () => {
    const body = dinner();
    const replies = await Promise.all([g.as.owner.addCost(id, body), g.as.owner.addCost(id, body)]);
    expect(replies.map((each) => each.status)).toEqual([200, 200]);
    expect((await view()).expenses).toHaveLength(1);
    expect((await view()).log).toHaveLength(1);
  });

  it('is for every member, viewers included, and is seen by all of them', async () => {
    await add({ paidBy: g.ids.viewer }, 'viewer');
    for (const who of ['owner', 'editor', 'viewer', 'other'] as const) expect((await view(who)).expenses).toHaveLength(1);
    expect(errorOf(await g.as.removed.split(id))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await g.as.stranger.addCost(id, dinner()))).toEqual([404, 'NOT_FOUND']);
  });

  it('never shows anyone’s email address or private budget', async () => {
    await g.as.viewer.addMyExpense(id, { title: 'Secret gift', amountMinor: 5 });
    await add();
    expect(JSON.stringify(await view())).not.toMatch(/@|Secret gift/);
  });
});

describe('changing and removing one', () => {
  const change = (who: Who, split: SplitView, more: object = {}) => {
    const [{ id: expenseId, version }] = split.expenses;
    return g.as[who].changeCost(id, expenseId, { version, ...fields({ amountMinor: 3_000, ...more }) });
  };

  it('works out the shares and balances anew, and says who changed it and when', async () => {
    const before = await add();
    const { status, json } = await change('editor', before);
    expect(status).toBe(200);
    expect(owed(json)).toEqual({ owner: 2_000, editor: -1_000, viewer: -1_000 });
    expect(json.expenses[0].version).toBe(2);
    expect(json.log[0]).toMatchObject({ kind: 'changed', actorId: g.ids.editor, amountMinor: 3_000, oldAmountMinor: 1_000 });
    expect(Date.parse(json.log[0].createdAt)).not.toBeNaN();
  });

  it('keeps what was removed in the history', async () => {
    const before = await add();
    const [{ id: expenseId, version }] = before.expenses;
    const { json } = await g.as.owner.removeCost(id, expenseId, { version });
    expect(json.expenses).toEqual([]);
    expect(json.balances).toEqual([]);
    expect(json.log[0]).toMatchObject({ kind: 'removed', actorId: g.ids.owner, title: 'Dinner', amountMinor: 1_000 });
    expect(await db.$count(splitShares)).toBe(0);
  });

  it('refuses a change based on what someone else has changed since', async () => {
    const before = await add();
    expect((await change('owner', before)).status).toBe(200);
    expect(errorOf(await change('editor', before, { amountMinor: 5 }))).toEqual([409, 'STALE_VERSION']);
    const [{ id: expenseId, version }] = before.expenses;
    expect(errorOf(await g.as.editor.removeCost(id, expenseId, { version }))).toEqual([409, 'STALE_VERSION']);
    expect((await view()).expenses[0].amountMinor).toBe(3_000);
  });

  it('lets one of two changes made at the same moment through', async () => {
    const before = await add();
    const replies = await Promise.all([change('owner', before), change('editor', before, { amountMinor: 6_000 })]);
    expect(replies.map((each) => each.status).sort()).toEqual([200, 409]);
    const [{ amountMinor, shares }] = (await view()).expenses;
    expect(shares.reduce((sum, each) => sum + each.shareMinor, 0)).toBe(amountMinor);
  });

  it('is for whoever added it, and for those who can edit the trip', async () => {
    const mine = await add({}, 'viewer');
    expect(mine.expenses[0].editable).toBe(true);
    expect((await view('other')).expenses[0].editable).toBe(false);
    expect(errorOf(await change('other', mine))).toEqual([403, 'FORBIDDEN']);
    const [{ id: expenseId, version }] = mine.expenses;
    expect(errorOf(await g.as.other.removeCost(id, expenseId, { version }))).toEqual([403, 'FORBIDDEN']);
    expect((await change('viewer', mine)).status).toBe(200);
    expect((await view('editor')).expenses[0].editable).toBe(true);
  });

  it('cannot reach an expense of another trip', async () => {
    const other = await groupTrip(db);
    const theirs = (
      await other.as.owner.addCost(other.trip.id, { ...dinner(), paidBy: other.ids.owner, split: { kind: 'equal', personIds: [other.ids.owner] } })
    ).json as SplitView;
    await add();
    expect(errorOf(await change('owner', theirs))).toEqual([404, 'NOT_FOUND']);
    expect(await db.$count(splitExpenses)).toBe(2);
  });
});

describe('paying back', () => {
  it('records a suggested payment, which clears it, and can be undone', async () => {
    const before = await add({ split: equal('owner', 'viewer') });
    const { status, json } = await pay(before, 'viewer', 'viewer', 'owner');
    expect(status).toBe(200);
    expect(json.balances).toEqual([]);
    expect(json.payments[0]).toMatchObject({ amountMinor: 500, currency: 'INR', removable: true });
    expect(json.log[0]).toMatchObject({ kind: 'paid', actorId: g.ids.viewer });
    const undone = (await g.as.owner.unpay(id, json.payments[0].id)).json as SplitView;
    expect(undone.balances).toEqual(before.balances.map((each) => ({ ...each, payments: expect.any(Array) })));
    expect(undone.log[0]).toMatchObject({ kind: 'unpaid', actorId: g.ids.owner, amountMinor: 500 });
  });

  it('is not recorded twice when two people press at the same moment', async () => {
    const before = await add({ split: equal('owner', 'viewer') });
    const replies = await Promise.all([pay(before, 'owner', 'viewer', 'owner'), pay(before, 'viewer', 'viewer', 'owner')]);
    expect(replies.map((each) => each.status).sort()).toEqual([200, 409]);
    expect((await view()).payments).toHaveLength(1);
  });

  it('is recorded once when the same request is sent again', async () => {
    const before = await add({ split: equal('owner', 'viewer') });
    const clientToken = randomUUID();
    expect((await pay(before, 'owner', 'viewer', 'owner', { clientToken })).status).toBe(200);
    expect((await pay(before, 'owner', 'viewer', 'owner', { clientToken })).status).toBe(200);
    expect((await view()).payments).toHaveLength(1);
  });

  it('never moves more than is owed, or the wrong way', async () => {
    const before = await add({ split: equal('owner', 'viewer') });
    expect(errorOf(await pay(before, 'owner', 'viewer', 'owner', { amountMinor: 501 }))).toEqual([400, 'BAD_INPUT']);
    expect(errorOf(await pay(before, 'owner', 'owner', 'viewer', { amountMinor: 1 }))).toEqual([400, 'BAD_INPUT']);
    expect((await view()).payments).toEqual([]);
  });

  it('is for the two people concerned, and for those who can edit the trip', async () => {
    const before = await add({ split: equal('owner', 'viewer') });
    expect((await view('other')).balances[0].payments[0].recordable).toBe(false);
    expect((await view('viewer')).balances[0].payments[0].recordable).toBe(true);
    expect(errorOf(await pay(before, 'other', 'viewer', 'owner'))).toEqual([403, 'FORBIDDEN']);
    const paid = (await pay(before, 'editor', 'viewer', 'owner')).json as SplitView;
    expect(errorOf(await g.as.other.unpay(id, paid.payments[0].id))).toEqual([403, 'FORBIDDEN']);
    expect((await g.as.viewer.unpay(id, paid.payments[0].id)).status).toBe(200);
  });
});

describe('people who are gone', () => {
  it('keeps a member who left in the history, by name, and lets the rest be settled', async () => {
    await add({ split: equal('owner', 'viewer') });
    expect((await g.as.viewer.removeMember(id, g.ids.viewer)).status).toBe(200);
    const split = await view();
    expect(split.people.find((each) => each.id === g.ids.viewer)).toEqual({ id: g.ids.viewer, name: 'viewer', member: false });
    expect(owed(split)).toEqual({ owner: 500, viewer: -500 });
    // Nothing new can be shared with them, but what names them can still be corrected.
    expect(errorOf(await g.as.owner.addCost(id, dinner()))).toEqual([400, 'BAD_INPUT']);
    const [{ id: expenseId, version }] = split.expenses;
    const body = fields({ split: equal('owner', 'viewer'), title: 'Supper' });
    expect((await g.as.owner.changeCost(id, expenseId, { version, ...body })).status).toBe(200);
    expect((await pay(split, 'owner', 'viewer', 'owner')).status).toBe(200);
    expect(errorOf(await g.as.viewer.split(id))).toEqual([404, 'NOT_FOUND']);
  });

  it('shows a deleted account without a name, and keeps every amount', async () => {
    await add({ paidBy: g.ids.editor }, 'editor');
    const before = await view();
    await db.delete(users).where(eq(users.id, g.ids.editor));
    const split = await view();
    expect(split.balances.map((each) => each.balances)).toEqual(before.balances.map((each) => each.balances));
    expect(split.expenses).toHaveLength(1);
    expect(split.people.find((each) => each.id === g.ids.editor)).toEqual({ id: g.ids.editor, name: null, member: false });
    const owner = tripApi(g.ids.owner);
    expect((await owner.split(id)).status).toBe(200);
  });

  it('goes with the trip', async () => {
    await add();
    expect((await g.as.owner.remove(id, { version: g.trip.version })).status).toBe(200);
    expect([await db.$count(splitExpenses), await db.$count(splitShares)]).toEqual([0, 0]);
  });
});

import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FairView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { cities, friendships, groupPlans, groupWishes, rateLimits, tripMembers, users } from '../db/schema';
import { testDb } from '../testing';
import { groupTrip, tripApi } from '../trips/testTrips';
import { fairApi } from './testApi';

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

type Who = 'owner' | 'editor' | 'viewer' | 'other' | 'removed' | 'stranger';
const as = (who: Who) => fairApi(g.ids[who]);
/** Whole rupees. */
const answer = (rupees: number, wishes: string[] = []) => ({ budgetMinor: rupees * 100, currency: 'INR', wishes });
async function say(who: Who, rupees: number, wishes: string[] = []) {
  const reply = await as(who).answer(id, answer(rupees, wishes));
  expect([reply.status, reply.json.error]).toEqual([200, undefined]);
  return reply.json as FairView;
}
const view = async (who: Who = 'owner'): Promise<FairView> => (await as(who).view(id)).json;
const errorOf = ({ status, json }: { status: number; json: { error?: { code: string } } }) => [status, json.error?.code];

describe('the basics everyone sees', () => {
  it('are set by those who can edit', async () => {
    expect(errorOf(await as('viewer').basics(id, { startKey: 'jaipur', days: 3 }))).toEqual([403, 'FORBIDDEN']);
    expect((await as('editor').basics(id, { startKey: 'jaipur', days: 3 })).status).toBe(200);
    expect(await view('viewer')).toMatchObject({ start: { key: 'jaipur' }, days: 3 });
    expect(errorOf(await as('owner').basics(id, { startKey: 'nowhere', days: 3 }))).toEqual([400, 'BAD_INPUT']);
    expect(errorOf(await as('owner').basics(id, { startKey: 'jaipur', days: 31 }))).toEqual([400, 'BAD_INPUT']);
  });
});

describe('a private answer', () => {
  it('is shown to its owner and counted for the others, nothing more', async () => {
    const own = await say('viewer', 13_579, ['beach', 'food']);
    expect(own.mine).toEqual({ budgetMinor: 1_357_900, currency: 'INR', wishes: ['beach', 'food'] });
    for (const who of ['owner', 'editor', 'other'] as const) {
      const seen = await view(who);
      expect(seen).toMatchObject({ mine: null, answered: 1 });
      expect(JSON.stringify(seen)).not.toMatch(/1357900|13579|beach/);
    }
  });

  it('is for members only, and is refused without repeating it', async () => {
    for (const who of ['stranger', 'removed'] as const) {
      expect(errorOf(await as(who).answer(id, answer(5_000)))).toEqual([404, 'NOT_FOUND']);
      expect(errorOf(await as(who).view(id))).toEqual([404, 'NOT_FOUND']);
    }
    for (const bad of [answer(0), answer(10, ['nature', 'hills', 'beach', 'food']), answer(10, ['food', 'food']), answer(10, ['golf'])]) {
      const reply = await as('owner').answer(id, bad);
      expect(errorOf(reply)).toEqual([400, 'BAD_INPUT']);
      expect(JSON.stringify(reply.json)).not.toContain('golf');
    }
  });

  it('can be changed and taken back', async () => {
    await say('owner', 8_000, ['food']);
    expect((await say('owner', 9_000)).mine).toMatchObject({ budgetMinor: 900_000, wishes: [] });
    expect((await as('owner').forget(id)).json).toMatchObject({ mine: null, answered: 0 });
    expect(await db.select().from(groupWishes)).toEqual([]);
  });

  it('stays in the currency it was typed in when the trip changes its own', async () => {
    await say('owner', 8_000);
    const trips = tripApi(g.ids.owner);
    expect((await trips.changeCurrency(id, { version: (await trips.get(id)).json.version, currency: 'JPY' })).status).toBe(200);
    expect((await view()).mine).toEqual({ budgetMinor: 800_000, currency: 'INR', wishes: [] });
    const [row] = await db.select().from(groupWishes);
    expect(row.budgetInr).toBe(8_000);
  });

  it('goes when the member leaves, is removed or deletes their account', async () => {
    for (const who of ['owner', 'editor', 'viewer', 'other'] as const) await say(who, 9_000);
    const count = () => db.$count(groupWishes);
    await tripApi(g.ids.viewer).removeMember(id, g.ids.viewer);
    expect(await count()).toBe(3);
    await tripApi(g.ids.owner).removeMember(id, g.ids.editor);
    expect(await count()).toBe(2);
    await db.delete(users).where(eq(users.id, g.ids.other));
    expect(await count()).toBe(1);
    await tripApi(g.ids.owner).remove(id, { version: (await tripApi(g.ids.owner).get(id)).json.version });
    expect(await count()).toBe(0);
    expect(await db.$count(groupPlans)).toBe(0);
    expect(await db.$count(tripMembers, eq(tripMembers.tripId, id))).toBe(0);
  });
});

/** Three answers, the lowest of them `lowest`, and a search from Jaipur. */
async function group(lowest = 10_000, days = 3) {
  await as('owner').basics(id, { startKey: 'jaipur', days });
  await say('owner', 40_000, ['heritage']);
  await say('editor', 30_000, ['food']);
  await say('viewer', lowest, ['hills']);
}
async function suggest(who: Who = 'owner'): Promise<FairView> {
  const reply = await as(who).suggest(id);
  expect([reply.status, reply.json.error]).toEqual([200, undefined]);
  return reply.json;
}
const plan = async () => (await db.select().from(groupPlans))[0];
const ceiling = async () => (await plan()).ceilingInr;
/** As if a day had passed. */
const nextDay = () => db.delete(rateLimits);
async function newMember() {
  const [{ id: userId }] = await db
    .insert(users)
    .values({ name: 'New', email: `new-${randomUUID()}@example.test`, emailVerified: true })
    .returning({ id: users.id });
  await db.insert(tripMembers).values({ tripId: id, userId, role: 'viewer' });
  return fairApi(userId);
}

describe('a round of suggestions', () => {
  it('needs a starting town and three answers', async () => {
    await say('owner', 9_000);
    await say('editor', 9_000);
    await say('viewer', 9_000);
    expect(errorOf(await as('owner').suggest(id))).toEqual([400, 'BAD_INPUT']);
    await as('owner').basics(id, { startKey: 'jaipur', days: 3 });
    await as('viewer').forget(id);
    expect(errorOf(await as('owner').suggest(id))).toEqual([400, 'BAD_INPUT']);
    expect((await view()).round).toBeNull();
    expect(errorOf(await as('stranger').suggest(id))).toEqual([404, 'NOT_FOUND']);
  });

  it('offers only what the lowest budget allows, the same to all, and says nothing of whose it is', async () => {
    await group(10_000);
    const { round } = await suggest('editor');
    expect(await ceiling()).toBe(9500);
    expect(round!.places.length).toBeGreaterThan(1);
    expect(round!.places.length).toBeLessThanOrEqual(6);
    for (const place of round!.places) {
      expect(place.highMinor).toBeLessThanOrEqual(950_000);
      expect(place.lowMinor).toBeLessThan(place.highMinor);
      expect(place).toMatchObject({ countryCode: 'IN', abroad: false, aboveMine: false, matched: null });
      expect(place.key).not.toBe('jaipur');
    }
    for (const who of ['owner', 'viewer', 'other'] as const) {
      const seen = await view(who);
      expect(seen.round).toEqual(round);
      const text = JSON.stringify({ ...seen, mine: null });
      expect(text).not.toMatch(/budget|ceiling|950000|wishes|heritage|hills/i);
    }
  });

  it('finds small towns too, not only known ones', async () => {
    await db.insert(cities).values({
      key: 'tiny-1', name: 'Tinytown', countryName: 'India', countryCode: 'IN', region: 'Asia', lat: 27.45, lng: 75.8,
      description: '', costLevel: 'budget', dailyCostInr: 1_500, population: 6_000,
    });
    await group(6_000);
    expect((await suggest()).round!.places.map(({ key }) => key)).toContain('tiny-1');
  });

  it('says so when nothing fits', async () => {
    await group(1_500);
    const { round } = await suggest();
    expect(round!.places).toEqual([]);
  });

  it('can be asked for three times a day for a trip, whoever asks', async () => {
    await group();
    await suggest('owner');
    await suggest('editor');
    await suggest('viewer');
    expect(errorOf(await as('other').suggest(id))).toEqual([429, 'RATE_LIMITED']);
    await nextDay();
    await suggest();
  });

  it('keeps its ceiling and places when the trip changes currency', async () => {
    await group(10_000);
    const before = await suggest();
    const trips = tripApi(g.ids.owner);
    await trips.changeCurrency(id, { version: (await trips.get(id)).json.version, currency: 'JPY' });
    const after = await suggest();
    expect(await ceiling()).toBe(9500);
    expect(after.round!.currency).toBe('JPY');
    expect(after.round!.places.map(({ key }) => key)).toEqual(before.round!.places.map(({ key }) => key));
  });

  it('follows someone who is counted and changes their answer, up or down', async () => {
    await group(10_000);
    await suggest();
    await say('viewer', 7_000);
    await suggest();
    expect(await ceiling()).toBe(5700);
    await say('viewer', 20_000);
    await suggest();
    expect(await ceiling()).toBe(19_000);
  });
});

/** Everyone who has answered looks at who is on the trip now, and saves the same again. */
async function confirm() {
  for (const { userId, budgetMinor, currency, wishes } of await db.select().from(groupWishes)) {
    expect((await fairApi(userId).answer(id, { budgetMinor, currency, wishes })).status).toBe(200);
  }
}

describe('someone joining or leaving cannot be read from the suggestions', () => {
  const leaving: [string, () => Promise<unknown>][] = [
    ['leaves', () => tripApi(g.ids.viewer).removeMember(id, g.ids.viewer)],
    ['is removed', () => tripApi(g.ids.owner).removeMember(id, g.ids.viewer)],
    ['deletes their account', () => db.delete(users).where(eq(users.id, g.ids.viewer))],
    ['takes their answer back', () => as('viewer').forget(id)],
    [
      'takes it back and answers again',
      async () => {
        await as('viewer').forget(id);
        await say('viewer', 50_000);
      },
    ],
  ];
  it.each(leaving)('the ceiling and wishes do not rise when the lowest %s', async (_, leave) => {
    await group(10_000);
    await say('other', 35_000);
    await confirm();
    await suggest();
    const before = await plan();
    await leave();
    await confirm();
    await suggest();
    expect(await ceiling()).toBe(9500);
    expect((await plan()).wishes.sort()).toEqual(before.wishes.sort());
    // Nor later.
    await say('owner', 90_000);
    await nextDay();
    await confirm();
    await suggest();
    expect(await ceiling()).toBe(9500);
  });

  it('leaves one newcomer out until a second one answers, and tells only them', async () => {
    await group(10_000);
    await confirm();
    const first = await suggest();
    const newcomer = await newMember();
    expect((await newcomer.answer(id, answer(3_000, ['beach']))).json.waiting).toBe(true);
    await confirm();
    const after = await suggest();
    expect(await ceiling()).toBe(9500);
    expect((await plan()).wishes).not.toContain('beach');
    expect(after.round).toEqual(first.round);
    const theirs: FairView = (await newcomer.view(id)).json;
    expect(theirs.waiting).toBe(true);
    expect(theirs.round!.places.some(({ aboveMine }) => aboveMine)).toBe(true);
    expect((await view('owner')).waiting).toBe(false);

    const second = await newMember();
    await second.answer(id, answer(25_000));
    await confirm();
    await suggest();
    expect(await ceiling()).toBe(2850);
    expect((await newcomer.view(id)).json.waiting).toBe(false);
  });

  it('does not let a member bring in a single newcomer by answering afresh', async () => {
    await group(10_000);
    await say('other', 35_000);
    await (await newMember()).answer(id, answer(45_000));
    await confirm();
    await suggest();
    const newcomer = await newMember();
    await newcomer.answer(id, answer(3_000, ['beach']));
    await as('owner').forget(id);
    await say('owner', 80_000);
    await confirm();
    await suggest();
    expect(await ceiling()).toBe(9500);
    expect((await plan()).wishes).not.toContain('beach');
    expect((await view('owner')).waiting).toBe(true);
    // Nor by leaving and coming back.
    await tripApi(g.ids.viewer).removeMember(id, g.ids.viewer);
    await db.insert(tripMembers).values({ tripId: id, userId: g.ids.viewer, role: 'viewer' });
    await say('viewer', 50_000);
    await as('owner').forget(id);
    await nextDay();
    await say('editor', 30_000);
    await confirm();
    await suggest('other');
    expect(await ceiling()).toBe(9500);
    expect((await plan()).wishes).not.toContain('beach');
  });

  it('does not let a member who held back their answer stand in for a second newcomer', async () => {
    await group(10_000);
    await confirm();
    await suggest();
    const newcomer = await newMember();
    await newcomer.answer(id, answer(3_000, ['beach']));
    // On the trip all along, and answering only now.
    await say('other', 90_000);
    await confirm();
    await suggest();
    expect(await ceiling()).toBe(9500);
    expect((await plan()).wishes).not.toContain('beach');
    expect((await newcomer.view(id)).json.waiting).toBe(true);
  });
});

describe('an answer is combined only with people its owner has seen', () => {
  const join = (who: Who) => db.insert(tripMembers).values({ tripId: id, userId: g.ids[who], role: 'viewer' });
  const remove = async (who: Who) => expect((await tripApi(g.ids.owner).removeMember(id, g.ids[who])).status).toBe(200);
  const befriend = (a: Who, b: Who) =>
    db.insert(friendships).values([
      { userId: g.ids[a], friendId: g.ids[b] },
      { userId: g.ids[b], friendId: g.ids[a] },
    ]);
  const everyone = async () => {
    await as('owner').basics(id, { startKey: 'jaipur', days: 3 });
    for (const who of ['owner', 'editor', 'viewer'] as const) await say(who, 90_000);
  };

  it('lists the others, and marks who is a friend', async () => {
    await befriend('viewer', 'owner');
    const { group } = await view('viewer');
    expect(group.map(({ id: memberId }) => memberId).sort()).toEqual([g.ids.owner, g.ids.editor, g.ids.other].sort());
    expect(group.filter(({ friend }) => friend).map(({ id: memberId }) => memberId)).toEqual([g.ids.owner]);
    expect(JSON.stringify(group)).not.toContain('@');
  });

  it('pauses when someone new joins, until it is saved again', async () => {
    await everyone();
    await join('stranger');
    expect(await view('editor')).toMatchObject({ paused: true, answered: 0 });
    expect(errorOf(await as('owner').suggest(id))).toEqual([400, 'BAD_INPUT']);
    for (const who of ['owner', 'editor', 'viewer'] as const) await say(who, 90_000);
    expect(await view('editor')).toMatchObject({ paused: false, answered: 3 });
    expect((await as('owner').suggest(id)).status).toBe(200);
  });

  it('stays when a friend of its owner joins', async () => {
    await say('viewer', 9_000);
    await befriend('viewer', 'stranger');
    await join('stranger');
    expect(await view('viewer')).toMatchObject({ paused: false, answered: 1 });
  });

  it('pauses when someone leaves, so that a group cannot be made smaller around it', async () => {
    await everyone();
    await remove('other');
    expect(await view('viewer')).toMatchObject({ paused: true, answered: 0 });
    expect(errorOf(await as('owner').suggest(id))).toEqual([400, 'BAD_INPUT']);
  });

  it('is not used by an owner who swaps others for a second account of their own', async () => {
    await as('owner').basics(id, { startKey: 'jaipur', days: 3 });
    await say('viewer', 9_000);
    await remove('editor');
    await remove('other');
    await join('stranger');
    await say('owner', 900_000);
    await say('stranger', 900_000);
    expect(errorOf(await as('owner').suggest(id))).toEqual([400, 'BAD_INPUT']);
  });

  it('is paused at once if the screen it was saved from did not list everyone', async () => {
    const reply = await as('viewer').answer(id, { ...answer(9_000), members: [g.ids.owner] });
    expect(reply.json).toMatchObject({ paused: true, answered: 0 });
  });
});

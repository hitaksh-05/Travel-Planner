import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FairView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { groupPlans, groupWishes, tripMembers, users } from '../db/schema';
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

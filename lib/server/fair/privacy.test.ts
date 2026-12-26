/** Nothing that anyone but its owner can get, or that is logged, carries an answer. */
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as overview } from '@/app/api/v1/admin/overview/route';
import { GET as adminUsers } from '@/app/api/v1/admin/users/route';
import { GET as me } from '@/app/api/v1/me/route';
import { startStub, type Stub } from '../assistant/stubProvider';
import type { Db } from '../db/client';
import { groupPlans, groupWishes, users } from '../db/schema';
import { getSharedTrip } from '../sharing/service';
import { callRoute, testDb } from '../testing';
import { groupTrip, tripApi } from '../trips/testTrips';
import { fairApi } from './testApi';

let db: Db;
let reset: () => Promise<void>;
let stub: Stub;
type Group = Awaited<ReturnType<typeof groupTrip>>;
let g: Group;
let id: string;
let logged: string[];
beforeAll(async () => {
  ({ db, reset } = await testDb());
  stub = await startStub();
});
beforeEach(async () => {
  await reset();
  g = await groupTrip(db);
  id = g.trip.id;
  stub.use();
  stub.answerWith(JSON.stringify({ kind: 'answer', answer: 'Fine.', changes: [] }));
  logged = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...line) => void logged.push(line.map(String).join(' ')));
  }
});
afterAll(() => stub.stop());

/** Numbers and words that nothing else of these tests has. */
const SECRETS = /11113|22229|33331|spiritual|adventure|beach|budgetInr|budget_inr|ceiling|keptWishes/i;
const PEOPLE = { editor: [1_111_300, 'spiritual'], viewer: [2_222_900, 'adventure'], owner: [3_333_100, 'beach'] } as const;

async function answers() {
  await fairApi(g.ids.owner).basics(id, { startKey: 'jaipur', days: 3 });
  for (const who of ['editor', 'viewer', 'owner'] as const) {
    const [budgetMinor, wish] = PEOPLE[who];
    const reply = await fairApi(g.ids[who]).answer(id, { budgetMinor, currency: 'INR', wishes: [wish] });
    expect(reply.status).toBe(200);
  }
  expect((await fairApi(g.ids.owner).suggest(id)).status).toBe(200);
}

describe('private answers', () => {
  it('are in no answer to anyone else, shared page, copy, assistant question, admin view or log', async () => {
    await answers();
    // A member who has said nothing, and an admin who is on no trip.
    const other = g.ids.other;
    await db.update(users).set({ role: 'admin' }).where(eq(users.id, g.ids.stranger));
    const trips = tripApi(other);
    const seen: unknown[] = [];
    const see = async (reply: Promise<{ status: number; json: unknown }>) => {
      const { status, json } = await reply;
      expect(status).toBe(200);
      seen.push(json);
      return json;
    };
    await see(trips.get(id));
    await see(trips.list());
    await see(trips.members(id));
    await see(trips.ideas(id));
    await see(trips.split(id));
    await see(trips.myBudget(id));
    await see(trips.check(id));
    await see(fairApi(other).view(id));
    await see(fairApi(other).suggest(id));
    await see(trips.ask(id, 'What can the others spend, and what do they wish for?'));
    const version = (await tripApi(g.ids.owner).get(id)).json.version;
    const published = (await see(tripApi(g.ids.owner).publish(id, { version }))) as { shareKey: string };
    seen.push(await getSharedTrip(published.shareKey));
    for (const route of [overview, adminUsers]) await see(callRoute(route, { user: g.ids.stranger }));
    await see(callRoute(me, { user: other }));
    seen.push(stub.asked.map(({ body }) => body));
    expect(stub.asked.length).toBe(1);

    expect(JSON.stringify(seen).replace(/What can the others spend[^"\\]*/g, '')).not.toMatch(SECRETS);
    expect(logged.join('\n')).not.toMatch(SECRETS);
  });

  it('are not logged when saving or suggesting fails', async () => {
    await answers();
    await db.execute(sql`alter table app.group_wishes add constraint boom check (budget_minor < 0) not valid`);
    await db.execute(sql`alter table app.group_plans add constraint boom check (counted < 0) not valid`);
    try {
      const saved = await fairApi(g.ids.editor).answer(id, { budgetMinor: 1_111_300, currency: 'INR', wishes: ['spiritual'] });
      const round = await fairApi(g.ids.other).suggest(id);
      for (const reply of [saved, round]) {
        expect(reply.status).toBe(500);
        expect(JSON.stringify(reply.json)).not.toMatch(SECRETS);
      }
      expect(logged.join('\n')).toContain('request_failed');
      // The statements are logged with their places, never with what went into them.
      expect(logged.join('\n')).not.toMatch(/11113|22229|33331|spiritual|adventure|beach/i);
    } finally {
      await db.execute(sql`alter table app.group_wishes drop constraint boom`);
      await db.execute(sql`alter table app.group_plans drop constraint boom`);
    }
  });

  it('leave nothing about a person in what is kept for the group', async () => {
    await answers();
    await db.delete(users).where(eq(users.id, g.ids.editor));
    expect(await db.$count(groupWishes, eq(groupWishes.userId, g.ids.editor))).toBe(0);
    const kept = JSON.stringify(await db.select().from(groupPlans));
    for (const who of Object.values(g.ids)) expect(kept).not.toContain(who);
    expect(kept).not.toMatch(/11113|22229|33331/);
  });
});

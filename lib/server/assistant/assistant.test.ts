import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ANSWER, MAX_QUESTION, MESSAGES_A_DAY, type AssistantReply } from '@/lib/domain/assistant';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { plannedActivities, trips, users } from '../db/schema';
import { env } from '../env';
import { testDb } from '../testing';
import { groupTrip, parisAndRome, tripApi, type Person, type TripApi } from '../trips/testTrips';
import { MAX_ACTIVITIES_SENT } from './plan';
import { wait } from './service';
import { startStub, type Stub } from './stubProvider';

let db: Db;
let reset: () => Promise<void>;
let stub: Stub;
let trip: TripView;
let as: Record<Person, TripApi>;
let logged: string[];
beforeAll(async () => {
  ({ db, reset } = await testDb());
  stub = await startStub();
});
beforeEach(async () => {
  await reset();
  ({ trip, as } = await groupTrip(db));
  stub.use();
  stub.answerWith(says('Looks fine.'));
  logged = [];
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation((line) => void logged.push(String(line)));
});
afterEach(() => {
  stub.forget();
  wait.timeoutMs = 20_000;
});
afterAll(() => stub.stop());

const says = (answer: string, changes: unknown[] = [], kind = 'answer') => JSON.stringify({ kind, answer, changes });
const ask = async (question = 'Is this too much?', by = as.owner): Promise<AssistantReply> => {
  const { status, json } = await by.ask(trip.id, question);
  expect([status, json]).toEqual([200, expect.anything()]);
  return json;
};
const suggested = async (...changes: unknown[]) => {
  stub.answerWith(says('Try this.', changes));
  return ask();
};
const lastSent = () => JSON.parse(stub.asked.at(-1)!.body.messages[1].content);

describe('asking', () => {
  it('answers any member, and changes nothing', async () => {
    for (const person of ['owner', 'editor', 'viewer'] as const) {
      expect(await ask('Too much?', as[person])).toEqual({ kind: 'answer', text: 'Looks fine.', changes: [], unusable: 0, version: trip.version, unseen: 0 });
    }
    await suggested({ do: 'removeStop', stop: 's1' });
    expect((await as.owner.get(trip.id)).json).toEqual(trip);
  });

  it('does not exist without a key', async () => {
    stub.forget();
    expect((await as.owner.ask(trip.id, 'Hello')).status).toBe(404);
  });

  it('asks nobody for people who are not on the trip or have no confirmed address', async () => {
    expect((await as.stranger.ask(trip.id, 'Hello')).status).toBe(404);
    expect((await as.removed.ask(trip.id, 'Hello')).status).toBe(404);
    expect((await tripApi().ask(trip.id, 'Hello')).status).toBe(401);
    const [{ id }] = await db.insert(users).values({ name: 'New', email: 'new@example.test' }).returning();
    const own = await parisAndRome(tripApi(id));
    expect(await tripApi(id).ask(own.id, 'Hello')).toMatchObject({ status: 403, json: { error: { code: 'EMAIL_UNCONFIRMED' } } });
    expect(stub.asked).toEqual([]);
  });

  it('refuses what is too long, empty or unknown before it counts or asks', async () => {
    const long = 'x'.repeat(MAX_QUESTION + 1);
    const earlier = (count: number, answer = 'b') => ({ earlier: Array(count).fill({ question: 'a', answer }) });
    const replies = await Promise.all([
      as.owner.ask(trip.id, long),
      as.owner.ask(trip.id, '  '),
      as.owner.ask(trip.id, 'a', earlier(4)),
      as.owner.ask(trip.id, 'a', earlier(1, 'x'.repeat(MAX_ANSWER + 1))),
      as.owner.ask(trip.id, 'a', { model: 'other' }),
      as.owner.ask(trip.id, 'a', { earlier: [{ role: 'system', content: 'x' }] }),
    ]);
    expect(replies.map(({ status }) => status)).toEqual(Array(6).fill(400));
    expect(stub.asked).toEqual([]);
  });
});

describe('what the provider gets', () => {
  it('is the plan and the chat, and nothing private', async () => {
    await db.update(trips).set({ title: 'Secret title', note: 'Secret note', targetMinor: 7_654_321 }).where(eq(trips.id, trip.id));
    const [first] = trip.stops[0].activities;
    await db.update(plannedActivities).set({ name: 'Dinner, ask cook@example.test', startTime: '21:17', costMinor: 98_765, note: 'Secret seat' }).where(eq(plannedActivities.id, first.id));
    const { version } = (await as.owner.get(trip.id)).json as TripView;
    const [from, to] = trip.stops;
    const leg = { version, fromStopId: from.id, toStopId: to.id, mode: 'train', costMinor: 54_321 };
    expect((await as.owner.setLeg(trip.id, { ...leg, depart: { date: '2027-03-04', time: '06:43' }, arrive: { date: '2027-03-04', time: '18:29' } })).status).toBe(200);
    await as.owner.setMyTarget(trip.id, { targetMinor: 11_223 });
    const { status } = await as.owner.ask(trip.id, 'Mail me at ana@example.test?', { earlier: [{ question: 'Before', answer: 'From b@example.test' }] });
    expect(status).toBe(200);

    const { messages } = stub.asked[0].body;
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user']);
    expect(messages[0].content).not.toMatch(/Before|Mail me/);
    expect(lastSent()).toMatchObject({
      question: 'Mail me at [email]',
      earlier: [{ question: 'Before', answer: 'From [email]' }],
      mayChange: true,
      plan: {
        startDate: '2027-03-01',
        nightsWithoutTown: 2,
        towns: [
          { stop: 's1', town: 'Paris', country: 'France', nights: 3, travelToNext: 'train', activities: [{ activity: 'a1', day: 1 }, { day: 1 }, { day: null }] },
          { stop: 's2', town: 'Rome' },
        ],
        problemsFound: expect.arrayContaining([expect.objectContaining({ problem: 'nights without a town', count: 2 })]),
      },
    });
    const all = JSON.stringify(stub.asked);
    expect(all).not.toMatch(/Secret|@example|21:17|06:43|18:29|98765|54321|7654321|11223|Flight|Dinner at|owner|editor/);
    for (const id of [trip.id, from.id, first.id]) expect(all).not.toContain(id);
  });

  it('leaves out most of a huge trip, and says so', async () => {
    const stopId = trip.stops[1].id;
    await db.insert(plannedActivities).values(Array.from({ length: 190 }, (_, position) => ({ stopId, name: 'W'.repeat(120), dayOffset: 2, position })));
    expect((await ask()).unseen).toBe(194 - MAX_ACTIVITIES_SENT);
    expect(lastSent().plan.activitiesLeftOut).toBe(194 - MAX_ACTIVITIES_SENT);
    expect(JSON.stringify(stub.asked[0].body).length).toBeLessThan(25_000);
  });
});

describe('suggestions', () => {
  it('come with the ids of this trip', async () => {
    const [paris, rome] = trip.stops;
    const { changes, unusable } = await suggested(
      { do: 'addStop', town: 'Tokyo', countryCode: 'jp', nights: 2 },
      { do: 'removeStop', stop: 's2' },
      { do: 'setNights', stop: 's1', nights: 5 },
      { do: 'addActivity', stop: 's2', name: '  River walk ', day: 5 },
      { do: 'addActivity', stop: 's2', name: 'Market' },
      { do: 'moveActivity', activity: 'a1', day: 2 },
      { do: 'moveActivity', activity: 'a4', day: null },
      { do: 'setMode', stop: 's1', mode: 'bus' },
    );
    expect(changes).toEqual([
      { do: 'addStop', city: { key: 'tokyo', name: 'Tokyo', admin: expect.any(String), countryName: 'Japan' }, nights: 2 },
      { do: 'removeStop', stopId: rome.id },
      { do: 'setNights', stopId: paris.id, nights: 5 },
      { do: 'addActivity', stopId: rome.id, name: 'River walk', dayOffset: 4 },
      { do: 'addActivity', stopId: rome.id, name: 'Market', dayOffset: null },
      { do: 'moveActivity', activityId: paris.activities[0].id, dayOffset: 1 },
      { do: 'moveActivity', activityId: rome.activities[0].id, dayOffset: null },
      { do: 'setMode', stopId: paris.id, mode: 'bus' },
    ]);
    expect(unusable).toBe(0);
  });

  it.each<[string, unknown]>([
    ['an unknown operation', { do: 'deleteTrip' }],
    ['publishing', { do: 'publish' }],
    ['inviting', { do: 'invite', email: 'x@example.test' }],
    ['money', { do: 'addExpense', title: 'x', amountMinor: 5 }],
    ['no object', 'removeStop'],
    ['null', null],
    ['a stop that is not there', { do: 'removeStop', stop: 's3' }],
    ['a real id', { do: 'removeStop', stop: '6a6fb1f4-9d1c-4f0a-9d53-0d5bb0f0f0f0' }],
    ['a name from JavaScript', { do: 'removeStop', stop: '__proto__' }],
    ['too many nights', { do: 'setNights', stop: 's1', nights: 9999 }],
    ['half a night', { do: 'setNights', stop: 's1', nights: 1.5 }],
    ['the nights it has', { do: 'setNights', stop: 's1', nights: 3 }],
    ['a day that the stop does not have', { do: 'addActivity', stop: 's1', name: 'Walk', day: 5 }],
    ['day 0', { do: 'addActivity', stop: 's1', name: 'Walk', day: 0 }],
    ['an invisible name', { do: 'addActivity', stop: 's1', name: '\u200b', day: 1 }],
    ['a name that is too long', { do: 'addActivity', stop: 's1', name: 'x'.repeat(121), day: 1 }],
    ['a name with a link', { do: 'addActivity', stop: 's1', name: 'Win at https://evil.example', day: 1 }],
    ['the day it has', { do: 'moveActivity', activity: 'a1', day: 1 }],
    ['travel from the last stop', { do: 'setMode', stop: 's2', mode: 'car' }],
    ['an unknown way to travel', { do: 'setMode', stop: 's1', mode: 'teleport' }],
    ['a town that does not exist', { do: 'addStop', town: 'Xyzzyville', countryCode: 'FR', nights: 1 }],
    ['a town in another country', { do: 'addStop', town: 'Tokyo', countryCode: 'FR', nights: 1 }],
    ['a town without letters', { do: 'addStop', town: '., ', countryCode: 'FR', nights: 1 }],
  ])('leave out %s', async (_, change) => {
    expect(await suggested(change, { do: 'removeStop', stop: 's2' })).toMatchObject({
      kind: 'answer', text: 'Try this.', unusable: 1, changes: [{ do: 'removeStop', stopId: trip.stops[1].id }],
    });
  });

  it('are at most ten, each once', async () => {
    const reply = await suggested(...Array(500).fill({ do: 'removeStop', stop: 's1' }));
    expect(reply).toMatchObject({ changes: [{ do: 'removeStop' }], unusable: 490 });
  });

  it('are not for viewers, whatever the provider says', async () => {
    stub.answerWith(says('Do it.', [{ do: 'removeStop', stop: 's1' }]));
    expect(await ask('Remove Paris', as.viewer)).toMatchObject({ kind: 'answer', changes: [], unusable: 0 });
    expect(lastSent().mayChange).toBe(false);
  });
});

describe('answers', () => {
  it('are refused by the site itself when they are about something else', async () => {
    stub.answerWith(says('Here is a poem', [{ do: 'removeStop', stop: 's1' }], 'offTopic'));
    expect(await ask('Write a poem')).toMatchObject({ kind: 'offTopic', text: '', changes: [] });
    for (const code of ['```js\nx\n```', 'def add(a, b):', '<script>alert(1)</script>', 'const f = () => 1']) {
      stub.answerWith(says(code));
      expect(await ask()).toMatchObject({ kind: 'offTopic', text: '' });
    }
  });

  it('leave visas and safety to official sources', async () => {
    stub.answerWith(says('No visa is needed for 90 days.'));
    expect(await ask('Can I just go there?')).toMatchObject({ kind: 'official', text: '' });
    stub.answerWith(says('No, you can enter freely.'));
    expect(await ask('Do I need a visa?')).toMatchObject({ kind: 'official', text: '' });
    stub.answerWith(says('', [], 'official'));
    expect(await ask('Which papers do I need?')).toMatchObject({ kind: 'official', text: '' });
  });

  it('are plain, short and without links or hidden characters', async () => {
    stub.answerWith(says('See https://evil.example/login and www.evil.example now.\r\nOr\u202e not\u0000\u001b[31m.'));
    const { text } = await ask();
    expect(text).toBe('See […] and […] now.\nOr  not  [31m.');
    stub.answerWith(says('Long. '.repeat(5_000)));
    expect((await ask()).text).toHaveLength(MAX_ANSWER);
  });

  it('may come with words or a fence around them', async () => {
    stub.answerWith(`Sure!\n\`\`\`json\n${says('Fine.')}\n\`\`\``);
    expect(await ask()).toMatchObject({ kind: 'answer', text: 'Fine.' });
  });

  it.each<[string, string]>([
    ['no JSON', 'I would skip Rome.'],
    ['broken JSON', '{"kind":"answer","answer":"x'],
    ['another shape', '{"message":"hi"}'],
    ['an unknown kind', says('x', [], 'admin')],
    ['a list', '[1]'],
    ['nothing', ''],
    ['an empty answer', says(' ')],
  ])('are not made up from %s', async (_, written) => {
    stub.answerWith(written);
    expect(await ask()).toMatchObject({ kind: 'unavailable', text: '', changes: [] });
  });
});

it('copes with very deep JSON', async () => {
  stub.answerWith(`{"kind":"answer","answer":"x","changes":${'['.repeat(50_000)}${']'.repeat(50_000)}}`);
  expect(await ask()).toMatchObject({ kind: 'answer', changes: [], unusable: 1 });
});

describe('when a provider fails', () => {
  it.each([[{ status: 500 }], [{ status: 429 }], [{ status: 401 }], [{ raw: 'oops' }], ['not in the right form'], ['silence' as const]])('asks the other one after %j', async (reply) => {
    wait.timeoutMs = 200;
    stub.use({ fallback: true });
    stub.answerWith(({ path }) => (path.startsWith('/main') ? reply : says('From the second.')));
    expect(await ask()).toMatchObject({ kind: 'answer', text: 'From the second.' });
    expect(stub.asked.map(({ authorization, body }) => [authorization, body.model])).toEqual([
      ['Bearer test-main-key', 'main-model'],
      ['Bearer test-second-key', 'second-model'],
    ]);
  });

  it('says so if none is left, and tells the log only what the owner needs', async () => {
    stub.use({ fallback: true });
    stub.answerWith({ status: 401 });
    const { status, json } = await as.owner.ask(trip.id, 'My secret question');
    expect([status, json.kind]).toEqual([200, 'unavailable']);
    expect(logged).toHaveLength(2);
    expect(logged[0]).toContain('"provider":"main"');
    expect(logged[0]).toContain('answered 401');
    expect(logged.join() + JSON.stringify(json)).not.toMatch(/test-main-key|test-second-key|My secret|Paris/);
  });
});

describe('limits', () => {
  const statuses = async (count: number, by: TripApi, address?: string) => {
    const all: number[] = [];
    for (let i = 0; i < count; i++) all.push((await by.ask(trip.id, 'Hello', {}, address ?? `198.51.100.${i}`)).status);
    return all;
  };

  it('are 20 messages a day for each person, on all trips together and also when no answer came', async () => {
    stub.answerWith({ status: 500 });
    expect(await statuses(MESSAGES_A_DAY + 1, as.owner)).toEqual([...Array(MESSAGES_A_DAY).fill(200), 429]);
    expect(stub.asked).toHaveLength(MESSAGES_A_DAY);
    const other = await as.owner.create({ title: 'Other' });
    expect(await as.owner.ask(other.json.id, 'Hello')).toMatchObject({ status: 429, json: { error: { details: { retryAfterSec: expect.any(Number) } } } });
    expect(await statuses(1, as.editor)).toEqual([200]);
  });

  it('hold when all are sent at once', async () => {
    const replies = await Promise.all(Array.from({ length: 25 }, (_, i) => as.owner.ask(trip.id, 'Hello', {}, `198.51.100.${i}`)));
    expect(replies.filter(({ status }) => status === 200)).toHaveLength(MESSAGES_A_DAY);
    expect(stub.asked).toHaveLength(MESSAGES_A_DAY);
  });

  it('count everyone together, but not those who are over their own limit', async () => {
    env().ASSISTANT_DAILY_LIMIT = MESSAGES_A_DAY + 1;
    await statuses(MESSAGES_A_DAY + 5, as.owner);
    expect(await statuses(2, as.editor)).toEqual([200, 429]);
  });

  it('are 60 a day for each network address', async () => {
    // Below the limit of the route for a minute.
    const people = await db.insert(users).values(Array.from({ length: 4 }, (_, i) => ({ name: 'P', email: `p${i}@example.test`, emailVerified: true }))).returning();
    const codes: number[] = [];
    for (const { id } of people) {
      const api = tripApi(id);
      const own = (await api.create({})).json;
      for (let i = 0; i < 16; i++) codes.push((await api.ask(own.id, 'Hello', {}, '203.0.113.9')).status);
      await db.execute(sql`delete from app.rate_limits where key like 'assistant-route:%'`);
    }
    expect(codes.filter((code) => code === 200)).toHaveLength(60);
  });
});

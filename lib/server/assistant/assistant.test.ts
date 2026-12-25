import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ANSWER, MAX_QUESTION, MESSAGES_A_DAY, MESSAGES_ON_FIRST_DAY, type AssistantReply } from '@/lib/domain/assistant';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, plannedActivities, rateLimits, trips, users } from '../db/schema';
import { env } from '../env';
import { testDb } from '../testing';
import { groupTrip, parisAndRome, tripApi, type Person, type TripApi } from '../trips/testTrips';
import { MAX_ACTIVITIES_SENT, MAX_PLAN_BYTES } from './plan';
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

  it.each(['東京の寺', '🏯🍣🗼⛩️', '"\\"\\'])('is limited in bytes, whatever it is written in: %s', async (text) => {
    const stopId = trip.stops[1].id;
    const name = text.repeat(30).slice(0, 120).toWellFormed();
    await db.insert(plannedActivities).values(Array.from({ length: 190 }, (_, position) => ({ stopId, name, dayOffset: 2, position, startTime: '10:00' })));
    const { unseen } = await ask();
    const { plan } = lastSent();
    expect(Buffer.byteLength(JSON.stringify(plan))).toBeLessThanOrEqual(MAX_PLAN_BYTES);
    const sent = plan.towns.flatMap((town: { activities: unknown[] }) => town.activities);
    expect(sent.length).toBeGreaterThan(50);
    expect(unseen).toBe(194 - sent.length);
    expect(plan.activitiesLeftOut).toBe(unseen);
  });

  it('has no opening hours, only that a place seems closed', async () => {
    const [{ id }] = await db.select().from(activities).limit(1);
    await db.update(activities).set({ openingHours: 'Mo-Su 03:33-04:44' }).where(eq(activities.id, id));
    await db.update(plannedActivities).set({ activityId: id, startTime: '12:00', dayOffset: 0 }).where(eq(plannedActivities.id, trip.stops[0].activities[0].id));
    await ask();
    expect(lastSent().plan.problemsFound).toContainEqual(expect.objectContaining({ problem: 'the place seems to be closed then' }));
    expect(JSON.stringify(stub.asked)).not.toMatch(/03:33|04:44/);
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
      { do: 'addStop', city: { key: 'tokyo', name: 'Tokyo', admin: expect.any(String), countryName: 'Japan', countryCode: 'JP' }, nights: 2 },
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
    ['a name with a bare domain', { do: 'addActivity', stop: 's1', name: 'Tickets at evil.example', day: 1 }],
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

  it.each([
    'Brauche ich ein Visum?', 'Touristenvisum nötig?', 'Welche Impfungen brauche ich?', 'Ai-je besoin d’un passeport ?', 'Y a-t-il du paludisme ?',
    '¿Necesito visado?', '¿Qué vacunas necesito?', 'Preciso de visto para entrar?', 'Serve il visto?', 'Ci vuole il passaporto?', 'Heb ik een paspoort nodig?',
    'Czy potrzebuję wizy?', 'Behöver jag vaccin?', 'Tarvitsenko viisumin?', 'Potřebuji vízum?', 'Χρειάζομαι βίζα;', 'Нужна ли виза?', 'Чи потрібна віза?',
    'Vize gerekiyor mu?', '需要签证吗？', '需要簽證嗎？', 'ビザは必要ですか', '비자가 필요한가요?', 'क्या मुझे वीज़ा चाहिए?', 'ভিসা লাগবে?', 'விசா தேவையா?',
    'هل أحتاج إلى تأشيرة؟', 'ต้องใช้วีซ่าไหม', 'Tôi có cần thị thực không?', 'Apakah perlu paspor?', 'Is there malaria?', 'Gibt es dort Malaria?', '有疟疾吗？', 'マラリアはありますか',
    'Behöver jag vi\u0301zum?',
  ])('leave it to official sources in other languages: %s', async (question) => {
    expect(await ask(question)).toMatchObject({ kind: 'official', text: '' });
    stub.answerWith(says(question));
    expect(await ask('And?')).toMatchObject({ kind: 'official', text: '' });
  });

  it.each([
    'Ho visto il Colosseo.', 'Vista de la ciudad', 'Un beau visage', 'Wizyta w muzeum', 'Визит в музей', 'Aşırı sıcak', '소비자 시장', 'ピザを食べる', 'Pass over the mountain', 'Bei Regen ins Museum',
  ])('are given to questions with words that only look alike: %s', async (question) => {
    expect(await ask(question)).toMatchObject({ kind: 'answer' });
  });

  it('are asked for in the language of the page', async () => {
    stub.answerWith(says('Très bien.'));
    expect((await as.owner.ask(trip.id, 'Est-ce trop ?', {}, undefined, 'fr-FR')).status).toBe(200);
    expect(lastSent()).toMatchObject({ language: 'French' });
    expect((await as.owner.ask(trip.id, 'Too much?')).status).toBe(200);
    expect(lastSent()).toMatchObject({ language: 'English' });
  });

  it.each([
    '¿Es seguro viajar allí?', '¿Qué tal la seguridad?', '¿Hay mucha delincuencia?', '¿Hay fiebre amarilla?',
    'Est-ce dangereux la nuit ?', 'Quelle est la sécurité là-bas ?', 'Y a-t-il de la criminalité ?',
    'क्या वहाँ जाना सुरक्षित है?', 'वहाँ सुरक्षा कैसी है?', 'क्या वहाँ खतरनाक है?', 'क्या वहाँ अपराध ज़्यादा है?', 'क्या पीला बुखार का टीका चाहिए?', 'क्या टीका लगवाना होगा?',
    '¿Es Nápoles segura de noche?', '¿Es Nápoles seguro de noche?', '¿Qué tan seguro es el barrio?', 'Es una zona muy segura', 'es bastante seguro',
    'Est-ce que Naples est sûre la nuit ?', 'Est-il sûr de se promener la nuit ?', 'Naples est très sûr la nuit',
    'क्या मुझे कोई टीके लगवाने होंगे?', 'कौन सा टीका चाहिए?', 'घूमना सेफ है?', 'क्या वहां खतरा है?',
  ])('leave safety and health to official sources in the languages of the site: %s', async (question) => {
    expect(await ask(question)).toMatchObject({ kind: 'official', text: '' });
  });

  it.each([
    'El seguro de viaje está en Roma.', 'Seguro que llueve.',
    'Bien sûr, voici une idée.', 'Je suis sûr que c’est beau.', 'Seguramente hace sol.', 'Para asegurar la entrada, reserva.', 'Estoy muy seguro de que te gustará.', 'Es un seguro de viaje.', 'सटीक समय क्या है?', 'La Sécurité sociale est un musée ?', 'दिन का टिकट कहाँ मिलेगा?', 'Une visite guidée ?',
  ])('are given to questions of those languages about other things: %s', async (question) => {
    expect(await ask(question)).toMatchObject({ kind: 'answer' });
  });

  it('keep a French list, which has a space before each semicolon', async () => {
    const list = 'Au programme\u202f:\n- le Louvre\u202f;\n- la tour Eiffel ;\n- un dîner.';
    stub.answerWith(says(list));
    expect(await ask('Quoi ?')).toMatchObject({ kind: 'answer', text: list });
    stub.answerWith(says('let x = 1;\nx += 2;\n'));
    expect(await ask('Quoi ?')).toMatchObject({ kind: 'offTopic' });
  });

  it('have no bare domains, but keep what only looks like one', async () => {
    await db.update(users).set({ createdAt: sql`now() - interval '2 days'` });
    const masked: [string, string][] = [
      ['Book at evil.example/login?a=1, then go.', 'Book at […] then go.'],
      ['Book at evil.com.', 'Book at […].'],
      ['(sub.evil-site.co.uk)', '([…])'],
      ['Go to EVIL.COM or t.co/x or xn--80ak6aa92e.xn--p1ai now', 'Go to […] or […] or […] now'],
      ['Siehe böse.de und пример.рф', 'Siehe […] und […]'],
      ['看evil。com吧', '看[…]吧'],
      ['Mail help@evil.com or ftp://evil.com/x', 'Mail […] or […]'],
      ['Open 203.0.113.9:8080/x or 123.com', 'Open […] or […]'],
    ];
    for (const [written, shown] of masked) {
      stub.answerWith(says(written));
      expect((await ask()).text).toBe(shown);
    }
    for (const plain of ['Walk 3.5 km, e.g. at 10.30 a.m. or 6 p.m.', 'Am 7.Mai um 9.30Uhr...', 'First Rome. Then Paris.', '很好。再见', 'Wait... and see']) {
      stub.answerWith(says(plain));
      expect((await ask()).text).toBe(plain);
    }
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
  const signedUp = (ago: string) => db.update(users).set({ createdAt: sql`now() - ${ago}::interval` });
  beforeEach(() => signedUp('2 days'));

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

  it('are lower for accounts that are less than a day old', async () => {
    await signedUp('23 hours');
    expect(await statuses(MESSAGES_ON_FIRST_DAY + 2, as.owner)).toEqual([...Array(MESSAGES_ON_FIRST_DAY).fill(200), 429, 429]);
    await signedUp('25 hours');
    // Those that were refused do not count.
    expect(await statuses(MESSAGES_A_DAY - MESSAGES_ON_FIRST_DAY + 1, as.owner)).toEqual([...Array(MESSAGES_A_DAY - MESSAGES_ON_FIRST_DAY).fill(200), 429]);
  });

  it('are for everyone together in a minute, and a refusal costs none of the day', async () => {
    env().ASSISTANT_MINUTE_LIMIT = 2;
    expect(await statuses(4, as.owner)).toEqual([200, 200, 429, 429]);
    expect(await as.editor.ask(trip.id, 'Hello')).toMatchObject({ status: 429, json: { error: { code: 'RATE_LIMITED' } } });
    const counts = await db.select().from(rateLimits);
    const daily = counts.filter(({ key }) => /^assistant(-all)?:/.test(key));
    expect(daily.map(({ count }) => count)).toEqual([2, 2]);
    expect(stub.asked).toHaveLength(2);
  });

  it('do not let someone who is over their own limit use up the minute of the others', async () => {
    await statuses(MESSAGES_A_DAY, as.owner);
    await db.execute(sql`delete from app.rate_limits where key like 'assistant-minute:%'`);
    env().ASSISTANT_MINUTE_LIMIT = 1;
    expect(await statuses(5, as.owner)).toEqual(Array(5).fill(429));
    expect(await statuses(1, as.editor)).toEqual([200]);
  });

  it('count the /48 of an IPv6 address as one network', async () => {
    const people = await db.insert(users).values(Array.from({ length: 5 }, (_, i) => ({ name: 'P', email: `v6-${i}@example.test`, emailVerified: true, createdAt: sql`now() - interval '2 days'` }))).returning();
    const codes: number[] = [];
    let i = 0;
    for (const { id } of people) {
      const api = tripApi(id);
      const own = (await api.create({})).json;
      for (let n = 0; n < 16; n++) codes.push((await api.ask(own.id, 'Hello', {}, `2001:db8:7:${(++i).toString(16)}::1`)).status);
    }
    expect(codes.filter((code) => code === 200)).toHaveLength(60);
    expect(await statuses(1, as.owner, '2001:db8:8::1')).toEqual([200]);
  });

  it('are 60 a day for each network address', async () => {
    // Below the limit of the route for a minute.
    const people = await db.insert(users).values(Array.from({ length: 4 }, (_, i) => ({ name: 'P', email: `p${i}@example.test`, emailVerified: true, createdAt: sql`now() - interval '2 days'` }))).returning();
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

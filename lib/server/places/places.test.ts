import { eq, isNotNull, sql } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getActivities } from '@/app/api/v1/cities/[key]/activities/route';
import { POST as openCityRoute } from '@/app/api/v1/cities/[key]/places/route';
import type { Activity, CityPlaces } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, cities, cityPlaceFetches, dailyCredits, plannedActivities, stops, users } from '../db/schema';
import { env } from '../env';
import * as rateLimiter from '../rateLimit';
import { callRoute, testDb } from '../testing';
import { parisAndRome, tripApi } from '../trips/testTrips';
import { CREDITS_PER_FETCH, fetchPlaces, parsePlaces } from './geoapify';
import sample from './geoapify.sample.json';
import * as queries from './queries';
import { placesFor } from './service';

const KEY = 'test-only-not-a-key';
const SIGHT = { category: 'sightseeing', durationMin: 90 } as const;

let db: Db;
let reset: () => Promise<void>;
let ana: string;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [{ id: ana }] = await db.insert(users).values({ name: 'Ana', email: 'ana@example.test', emailVerified: true }).returning();
  env().GEOAPIFY_API_KEY = KEY;
});
afterEach(() => {
  delete env().GEOAPIFY_API_KEY;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const place = (id: string, name: string | undefined, more: object = {}) => ({
  type: 'Feature',
  properties: { place_id: id, name, lat: 48.86, lon: 2.35, ...more },
});

/** A pretend Geoapify. Gives the addresses that were asked. */
function geoapify(answer: (kind: string) => unknown = () => []): URL[] {
  const asked: URL[] = [];
  vi.stubGlobal('fetch', async (input: URL, init: RequestInit) => {
    expect(init.body).toBeUndefined();
    expect(init.headers).toBeUndefined();
    if (new URL(input).hostname !== 'api.geoapify.com') return new Response('', { status: 404 });
    asked.push(new URL(input));
    const features = await answer(new URL(input).searchParams.get('categories')!);
    return features instanceof Response ? features : Response.json({ type: 'FeatureCollection', features });
  });
  return asked;
}
const one = (id: string, name: string) => (kind: string) => (kind === 'tourism.sights' ? [place(id, name)] : []);

const open = async (key = 'paris', user = ana, address?: string): Promise<CityPlaces> => {
  const { status, json } = await callRoute(openCityRoute, { user, method: 'POST', params: { key }, address });
  expect(status).toBe(200);
  return json;
};
const found = (list: Activity[]) => list.filter(({ source }) => source === 'geoapify').map(({ name }) => name);
const visitor = (id: string, network = 'home') => ({ id, emailConfirmed: true, network });
const addUser = async (name: string, emailVerified = true) =>
  (await db.insert(users).values({ name, email: `${name}@example.test`, emailVerified }).returning())[0].id;
const tooMany = () => new Response('', { status: 429 });
const makeOld = () => db.update(cityPlaceFetches).set({ fetchedAt: sql`now() - interval '91 days'` });

describe('reading an answer', () => {
  it('takes English names, hours and Wikidata from new and old fields, and skips what has no name', () => {
    expect(parsePlaces(sample, SIGHT)).toEqual([
      {
        placeId: '51example0001', name: 'Village Museum', ...SIGHT, lat: 48.85, lng: 2.35, wikidataId: 'Q1234567',
        description: '1 Rue Exemple, 75000 Exampleville, France', openingHours: 'Tu-Su 10:00-18:00',
      },
      {
        placeId: '51example0002', name: 'Old Tower', ...SIGHT, lat: 48.86, lng: 2.36, wikidataId: 'Q7654321',
        description: 'Place Exemple, 75000 Exampleville, France', openingHours: 'Mo-Fr 09:00-17:00',
      },
    ]);
  });

  it('skips single places that make no sense, and cleans up the others', () => {
    const features = [
      null, 5, {}, { properties: null }, place('', 'No id'), place('a', 'Far', { lat: 91 }), place('b', 'Text', { lon: '2' }), place('c', '  '),
      place('d', 'Odd', { opening_hours: 5, wiki_and_media: 'x', datasource: [], name_international: null, address_line2: {} }),
      place('e', 'Bad\0 \ud800', { wiki_and_media: { wikidata: 'Q1;Q2' } }),
      place('f', 'x'.repeat(500)),
      place('g'.repeat(256), 'Long id'),
    ];
    const places = parsePlaces({ features }, SIGHT);
    expect(places.map(({ name }) => name)).toEqual(['Odd', 'Bad \ufffd', `${'x'.repeat(199)}…`]);
    expect(places[0]).toMatchObject({ openingHours: null, wikidataId: null, description: '' });
    expect(places[1].wikidataId).toBeNull();
  });

  it.each([null, [], {}, { features: 'x' }, { statusCode: 400 }])('refuses %j', (answer) => {
    expect(() => parsePlaces(answer, SIGHT)).toThrow('something else');
  });
});

describe('asking Geoapify', () => {
  it('sends the position and the kinds of places, and nothing else', async () => {
    const asked = geoapify();
    await fetchPlaces({ lat: 48.8, lng: 2.3 }, AbortSignal.timeout(1_000));
    expect(asked.map(({ searchParams }) => Object.fromEntries(searchParams))).toEqual(
      [['entertainment.museum', '20'], ['tourism.sights', '40'], ['leisure.park', '20'], ['catering.restaurant', '20']].map(
        ([categories, limit]) => ({
          categories, limit, conditions: 'named', filter: 'circle:2.3,48.8,10000', bias: 'proximity:2.3,48.8', apiKey: KEY,
        }),
      ),
    );
    expect(CREDITS_PER_FETCH).toBe(5);
  });

  it('lists a place once, also if it is of two kinds or drawn twice', async () => {
    geoapify((kind) => {
      if (kind === 'entertainment.museum') return [place('m', 'Museum')];
      return kind === 'tourism.sights' ? [place('m', 'Museum'), place('t', 'Tower'), place('t2', 'tower')] : [];
    });
    const { places } = await fetchPlaces({ lat: 1, lng: 1 }, AbortSignal.timeout(1_000));
    expect(places.map(({ placeId, category, durationMin }) => [placeId, category, durationMin])).toEqual([['m', 'culture', 120], ['t', 'sightseeing', 90]]);
  });

  it('asks again after a pause when it was too fast', async () => {
    let refused = false;
    const asked = geoapify((kind) => {
      if (kind !== 'leisure.park' || refused) return [place(kind, kind)];
      refused = true;
      return tooMany();
    });
    const start = Date.now();
    const { places, missing } = await fetchPlaces({ lat: 1, lng: 1 }, AbortSignal.timeout(5_000));
    expect(places).toHaveLength(4);
    expect(missing).toEqual([]);
    expect(asked).toHaveLength(5);
    expect(Date.now() - start).toBeGreaterThanOrEqual(1_000);
  });

  it('gives up on a list that stays refused, without waiting past the time limit', async () => {
    geoapify((kind) => (kind === 'leisure.park' ? tooMany() : [place(kind, kind)]));
    const start = Date.now();
    const { places, missing } = await fetchPlaces({ lat: 1, lng: 1 }, AbortSignal.timeout(300));
    expect(places).toHaveLength(3);
    expect(missing).toHaveLength(1);
    expect(Date.now() - start).toBeLessThan(900);
  });
});

describe('POST /cities/:key/places', () => {
  it('fetches once and then uses what is saved, without a price', async () => {
    const asked = geoapify(one('t', 'Tower'));
    const first = await open();
    expect(first.status).toBe('ready');
    const tower = first.activities.find(({ name }) => name === 'Tower');
    expect(tower).toMatchObject({ costInr: null, category: 'sightseeing', source: 'geoapify', lat: 48.86, lng: 2.35, openingHours: null });
    // The app's own come first.
    expect(first.activities[0].source).toBeNull();
    expect(first.activities.at(-1)).toEqual(tower);
    expect(await open()).toEqual(first);
    expect(asked).toHaveLength(4);
    expect(await db.select({ credits: dailyCredits.credits }).from(dailyCredits)).toEqual([{ credits: 5 }]);
  });

  it('fetches once for several requests at the same time', async () => {
    const asked = geoapify(async (kind) => {
      await new Promise((done) => setTimeout(done, 300));
      return one('t', 'Tower')(kind);
    });
    const all = await Promise.all([open(), open(), open()]);
    expect(all.map(({ status }) => status)).toEqual(['ready', 'ready', 'ready']);
    for (const { activities } of all) expect(found(activities)).toEqual(['Tower']);
    expect(asked).toHaveLength(4);
  });

  it('gives two towns that share a place one each', async () => {
    geoapify(one('t', 'Tower'));
    expect(found((await open('paris')).activities)).toEqual(['Tower']);
    expect(found((await open('rome')).activities)).toEqual(['Tower']);
    expect(found((await open('paris')).activities)).toEqual(['Tower']);
  });

  it('leaves out what the app lists itself', async () => {
    const [own] = await db.select().from(activities).where(eq(activities.key, 'act-paris-1'));
    geoapify(one('t', own.name.toUpperCase()));
    expect(found((await open()).activities)).toEqual([]);
  });

  it('shows an old list at once, renews it after the reply, and leaves plans alone', async () => {
    geoapify((kind) => (kind === 'tourism.sights' ? [place('a', 'Planned'), place('b', 'Gone'), place('c', 'Renamed')] : []));
    const { activities: list } = await open();
    const api = tripApi(ana);
    const trip = await parisAndRome(api);
    const activityKey = list.find(({ name }) => name === 'Planned')!.key;
    const { json: planned } = await api.addActivity(trip.id, trip.stops[0].id, { version: 1, activityKey, dayOffset: 0 });
    expect(planned.stops[0].activities[0]).toMatchObject({ name: 'Planned', activityKey, costMinor: null, costBasis: 'person', durationMin: 90, lat: 48.86, lng: 2.35 });

    await makeOld();
    geoapify(one('c', 'New name'));
    const old = await open();
    expect(old.status).toBe('stale');
    expect(found(old.activities)).toEqual(['Gone', 'Planned', 'Renamed']);
    const renewed = await open();
    expect(renewed.status).toBe('ready');
    expect(found(renewed.activities)).toEqual(['New name', 'Planned']);
    expect((await api.get(trip.id)).json).toEqual(planned);
    expect(await db.$count(plannedActivities, isNotNull(plannedActivities.activityId))).toBe(1);
  });

  it('gives visitors who are not logged in only what is saved', async () => {
    const asked = geoapify(one('t', 'Tower'));
    expect((await callRoute(openCityRoute, { method: 'POST', params: { key: 'paris' } })).status).toBe(401);
    expect(found((await callRoute(getActivities, { params: { key: 'paris' } })).json)).toEqual([]);
    expect(asked).toHaveLength(0);
    await open();
    expect(found((await callRoute(getActivities, { params: { key: 'paris' } })).json)).toEqual(['Tower']);
  });

  it('does not know every city', async () => {
    geoapify();
    expect((await callRoute(openCityRoute, { user: ana, method: 'POST', params: { key: 'nowhere' } })).status).toBe(404);
  });

  it('stops before today has cost 2,500 credits, for this day only', async () => {
    const asked = geoapify(one('t', 'Tower'));
    await db.insert(dailyCredits).values({ day: sql`(now() at time zone 'utc')::date`, credits: 2_495 });
    expect((await open('paris')).status).toBe('ready');
    const refused = await open('rome');
    expect(refused.status).toBe('limit');
    expect(refused.activities.length).toBeGreaterThan(0);
    expect(asked).toHaveLength(4);
    await db.update(dailyCredits).set({ day: sql`${dailyCredits.day} - 1` });
    expect((await open('rome')).status).toBe('ready');
  });

  it('stops at 20 new cities a day for each person', async () => {
    geoapify();
    const keys = (await db.select({ key: cities.key }).from(cities).limit(21)).map(({ key }) => key);
    for (const key of keys.slice(0, 20)) expect(await placesFor(key, visitor(ana))).toBe('ready');
    expect(await placesFor(keys[20], visitor(ana))).toBe('limit');
    expect(await placesFor(keys[0], visitor(ana))).toBe('ready');
    expect(await placesFor(keys[20], visitor(await addUser('ben')))).toBe('ready');
  });

  it('stops at 60 new cities a day for each network, however many accounts it has', async () => {
    geoapify();
    const [rome] = await db.select().from(cities).where(eq(cities.key, 'rome'));
    const keys = Array.from({ length: 61 }, (_, i) => `town-${i}`);
    await db.insert(cities).values(keys.map((key) => ({ ...rome, id: undefined, key })));
    const people = await Promise.all(['a', 'b', 'c', 'd'].map((name) => addUser(name)));
    for (const [i, key] of keys.slice(0, 60).entries()) expect(await placesFor(key, visitor(people[i % 4]))).toBe('ready');
    expect(await placesFor(keys[60], visitor(people[0]))).toBe('limit');
    expect(await placesFor(keys[60], visitor(people[0], 'elsewhere'))).toBe('ready');
  });

  it('looks nothing up for someone who has not confirmed their email, but shows what is saved', async () => {
    const asked = geoapify(one('t', 'Tower'));
    const eve = await addUser('eve', false);
    const refused = await open('paris', eve);
    expect(refused.status).toBe('unconfirmed');
    expect(refused.activities.length).toBeGreaterThan(0);
    expect(asked).toHaveLength(0);
    expect(await db.$count(dailyCredits)).toBe(0);
    await open('paris', ana);
    expect(await open('paris', eve)).toMatchObject({ status: 'ready' });
    await makeOld();
    const before = asked.length;
    const old = await open('paris', eve);
    expect(old.status).toBe('stale');
    expect(found(old.activities)).toEqual(['Tower']);
    expect(asked).toHaveLength(before);
  });

  it('counts the network address of the request', async () => {
    geoapify();
    const seen = vi.spyOn(rateLimiter, 'isAllowed');
    await open('paris', ana, '203.0.113.7');
    expect(seen).toHaveBeenCalledWith('new-cities-network', '203.0.113.7', expect.anything());
  });

  it('keeps the lists that worked, and completes them an hour later', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    geoapify((kind) => (kind === 'leisure.park' ? new Response('', { status: 500 }) : one('t', 'Tower')(kind)));
    const first = await open();
    expect(first.status).toBe('ready');
    expect(found(first.activities)).toEqual(['Tower']);

    const asked = geoapify((kind) => (kind === 'leisure.park' ? [place('p', 'Park')] : one('t', 'Tower')(kind)));
    expect(found((await open()).activities)).toEqual(['Tower']);
    expect(asked).toHaveLength(0);
    await db.update(cityPlaceFetches).set({ retryAt: sql`${cityPlaceFetches.retryAt} - interval '1 hour'` });
    await open();
    const complete = await open();
    expect(complete.status).toBe('ready');
    expect(found(complete.activities)).toEqual(['Park', 'Tower']);
  });

  it('deletes nothing because a list is missing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    geoapify((kind) => (kind === 'leisure.park' ? [place('p', 'Park')] : one('t', 'Tower')(kind)));
    await open();
    await makeOld();
    geoapify((kind) => (kind === 'leisure.park' ? new Response('', { status: 500 }) : one('t', 'New name')(kind)));
    await open();
    expect(found((await open()).activities)).toEqual(['New name', 'Park']);
  });

  it('does without a key', async () => {
    env().GEOAPIFY_API_KEY = undefined;
    const asked = geoapify();
    const { status, activities } = await open();
    expect(status).toBe('unavailable');
    expect(activities.length).toBeGreaterThan(0);
    expect(asked).toHaveLength(0);
  });

  it.each([
    ['an error', () => new Response('no', { status: 500 })],
    ['a refused key', () => new Response('no', { status: 401 })],
    ['a web page', () => new Response('<html>')],
    ['something else', () => Response.json({ ok: true })],
    ['no answer', () => Promise.reject(new TypeError(`fetch failed for ?apiKey=${KEY}`, { cause: new Error(KEY) }))],
    ['a timeout', () => Promise.reject(new DOMException(`Too late: ${KEY}`, 'TimeoutError'))],
  ])('says so after %s, keeps what is saved, waits a while and never logs the key', async (_, answer) => {
    const lines: string[] = [];
    for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation((line) => void lines.push(String(line)));
    const asked = geoapify(answer);
    const { status, activities } = await open();
    expect(status).toBe('unavailable');
    expect(activities.length).toBeGreaterThan(0);
    expect(lines).toHaveLength(1);
    expect(lines.join()).toContain('places_failed');
    expect(lines.join()).not.toContain(KEY);
    expect(lines.join()).not.toContain(ana);

    const before = asked.length;
    geoapify(one('t', 'Tower'));
    expect((await open()).status).toBe('unavailable');
    expect(asked).toHaveLength(before);
    await db.update(cityPlaceFetches).set({ retryAt: sql`now() - interval '1 second'` });
    expect((await open()).status).toBe('ready');
  });

  it('goes on when the server that was fetching has stopped', async () => {
    geoapify(one('t', 'Tower'));
    const [{ id }] = await db.select().from(cities).where(eq(cities.key, 'paris'));
    await db.insert(cityPlaceFetches).values({ cityId: id, startedAt: sql`now() - interval '2 minutes'` });
    expect((await open()).status).toBe('ready');
  });

  describe('when the database has enough places', () => {
    const { makeRoom } = queries;
    const withMost = (most: number) =>
      vi.spyOn(queries, 'makeRoom').mockImplementation((cityId) => makeRoom(cityId, { needed: 1, most }));
    const savedIn = async (key: string) => found((await callRoute(getActivities, { params: { key } })).json);

    it('removes those that were fetched first and that no trip has, and can look them up again', async () => {
      geoapify((kind) => (kind === 'tourism.sights' ? [place('a', 'Planned'), place('b', 'Spare')] : []));
      const { activities: list } = await open('paris');
      const api = tripApi(ana);
      const trip = await parisAndRome(api);
      const activityKey = list.find(({ name }) => name === 'Planned')!.key;
      const { json: planned } = await api.addActivity(trip.id, trip.stops[0].id, { version: 1, activityKey, dayOffset: 0 });
      await db.update(cityPlaceFetches).set({ fetchedAt: sql`now() - interval '2 days'` });
      await open('rome');

      withMost(4);
      geoapify(one('c', 'Third'));
      expect((await open('tokyo')).status).toBe('ready');
      expect(await savedIn('paris')).toEqual(['Planned']);
      expect(await savedIn('rome')).toEqual(['Planned', 'Spare']);
      expect(await savedIn('tokyo')).toEqual(['Third']);
      expect((await api.get(trip.id)).json).toEqual(planned);

      geoapify((kind) => (kind === 'tourism.sights' ? [place('a', 'Planned'), place('b', 'Spare')] : []));
      const again = await open('paris');
      expect(again.status).toBe('ready');
      expect(found(again.activities)).toEqual(['Planned', 'Spare']);
    });

    it('never removes those of the app itself, or of the city that is being opened', async () => {
      const own = await db.$count(activities);
      geoapify(one('t', 'Tower'));
      await open('paris');
      await makeOld();
      withMost(1);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await open('paris');
      expect(await savedIn('paris')).toEqual(['Tower']);
      expect(await db.$count(activities)).toBe(own + 1);
    });

    it('looks nothing up, and spends nothing, when trips use all of them', async () => {
      const lines = vi.spyOn(console, 'error').mockImplementation(() => {});
      geoapify(one('t', 'Tower'));
      const { activities: list } = await open('paris');
      const api = tripApi(ana);
      const trip = await parisAndRome(api);
      await api.addActivity(trip.id, trip.stops[0].id, { version: 1, activityKey: list.at(-1)!.key, dayOffset: 0 });
      withMost(1);
      const asked = geoapify(one('t', 'Tower'));
      expect((await open('rome')).status).toBe('unavailable');
      expect(asked).toHaveLength(0);
      expect(await db.select({ credits: dailyCredits.credits }).from(dailyCredits)).toEqual([{ credits: 5 }]);
      expect(await savedIn('paris')).toEqual(['Tower']);
      expect(String(lines.mock.calls)).toContain('places_full');
    });
  });

  it('deletes the places with their city', async () => {
    geoapify(one('t', 'Tower'));
    const [city] = await db.select().from(cities).where(sql`not exists (select from ${stops} where ${stops.cityId} = ${cities.id})`).limit(1);
    await open(city.key);
    await db.execute(sql`delete from app.itinerary_days where city_id = ${city.id}`);
    await db.delete(cities).where(eq(cities.id, city.id));
    expect(await db.$count(activities, eq(activities.cityId, city.id))).toBe(0);
  });
});

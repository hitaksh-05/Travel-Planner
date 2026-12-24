import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { GET as getActivities } from '@/app/api/v1/cities/[key]/activities/route';
import { GET as getCity } from '@/app/api/v1/cities/[key]/route';
import { GET as getCities } from '@/app/api/v1/cities/route';
import { GET as getHealth } from '@/app/api/v1/health/route';
import { READY_MADE_TRIPS } from '@/lib/data/readyMade';
import type { Activity, City } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, cities, itineraries, itineraryDays } from '../db/schema';
import { callRoute, testDb } from '../testing';
import { findCities, POPULAR_FIRST } from './queries';
import { loadCatalogue } from './load';
import { loadTowns, type TownRow } from './towns';

let db: Db;
beforeAll(async () => {
  ({ db } = await testDb());
});

async function search(query: Record<string, string>): Promise<string[]> {
  const { status, json } = await callRoute(getCities, { query });
  expect(status).toBe(200);
  return (json as City[]).map((city) => city.key);
}

describe('catalogue load', () => {
  const snapshot = async () => ({
    cities: await db.select({ id: cities.id, key: cities.key }).from(cities).orderBy(cities.key),
    activities: await db.select({ id: activities.id, key: activities.key }).from(activities).orderBy(activities.key),
    itineraries: await db.select({ id: itineraries.id, key: itineraries.key }).from(itineraries).orderBy(itineraries.key),
    days: await db.$count(itineraryDays),
  });

  it('defect 3: loads every city, and loading again changes no ids', async () => {
    const before = await snapshot();
    expect(before.cities).toHaveLength(39);
    expect(before.activities).toHaveLength(20);
    expect(before.itineraries).toHaveLength(12);
    expect(before.days).toBe(READY_MADE_TRIPS.reduce((sum, trip) => sum + trip.days.length, 0));
    await loadCatalogue(db);
    expect(await snapshot()).toEqual(before);
  });

  it('updates changed items and keeps items it does not know', async () => {
    const [rome] = await db.select().from(cities).where(eq(cities.key, 'rome'));
    await db.update(cities).set({ description: 'old' }).where(eq(cities.id, rome.id));
    await db.insert(cities).values({ ...rome, id: undefined, key: 'added-by-admin' });
    await loadCatalogue(db);
    const [after] = await db.select().from(cities).where(eq(cities.key, 'rome'));
    expect(after).toEqual(rome);
    expect(await db.$count(cities, eq(cities.key, 'added-by-admin'))).toBe(1);
    await db.delete(cities).where(eq(cities.key, 'added-by-admin'));
  });
});

describe('GET /cities', () => {
  it('lists all cities, most popular first, without internal ids or ratings', async () => {
    const { json } = await callRoute(getCities, {});
    expect(json).toHaveLength(39);
    expect(json[0]).toEqual({
      key: 'tokyo',
      name: 'Tokyo',
      countryName: 'Japan',
      countryCode: 'JP',
      region: 'Asia',
      lat: 35.6762,
      lng: 139.6503,
      imageUrl: expect.stringMatching(/^https:/),
      imageCredit: null,
      description: expect.any(String),
      costLevel: 'moderate',
      dailyCostInr: 10500,
      popularity: 99,
      admin: '',
      costFromCountry: false,
    });
  });

  it('finds nothing, without failing, for symbols', async () => {
    for (const q of ['((', '%%', '__', '\\\\', '％％', '＼＼', "''", 'r%e', 'r_me']) expect(await search({ q })).toEqual([]);
  });

  it('lists everything as usual for a text too short to search with', async () => {
    const all = await search({});
    for (const q of ['r', '%', '東', '🗼', ' ', '., ,', 'r.']) expect(await search({ q })).toEqual(all);
  });

  it('ignores case and accents', async () => {
    // The last one is "TÜRKİYE" typed with separate accent characters.
    for (const q of ['turkiye', 'TÜRKİYE', 'türkiye', ' Turkey ', 'TÜRKİYE'.normalize('NFD')]) {
      expect(await search({ q })).toEqual(['istanbul']);
    }
  });

  it('reads the usual list from an index', async () => {
    const plan = await db.transaction(async (tx) => {
      await tx.execute(sql`set local enable_seqscan = off`);
      await tx.execute(sql`set local enable_sort = off`);
      const { rows } = await tx.execute(sql`explain ${tx.select().from(cities).orderBy(...POPULAR_FIRST).limit(60)}`);
      return rows.map((row) => row['QUERY PLAN']).join('\n');
    });
    expect(plan).toContain('Index Scan using cities_by_popularity');
    expect(plan).not.toContain('Sort');
  });

  it('lets one address search 120 times a minute', async () => {
    const statuses = [];
    for (let i = 0; i < 121; i++) statuses.push((await callRoute(getCities, { query: { q: 'rome' }, address: '192.0.2.77' })).status);
    expect(statuses).toEqual([...Array(120).fill(200), 429]);
    expect((await callRoute(getCity, { params: { key: 'rome' }, address: '192.0.2.77' })).status).toBe(200);
  });

  it('filters by region and cost', async () => {
    expect(await search({ region: 'Middle East' })).toEqual(['dubai', 'abu-dhabi']);
    expect(await search({ region: 'Europe', costLevel: 'budget' })).toEqual(['istanbul']);
    expect(await search({ region: 'Asia', q: 'japan' })).toEqual(['tokyo', 'kyoto', 'osaka']);
    expect((await callRoute(getCities, { query: { costLevel: 'cheap' } })).status).toBe(400);
  });
});

describe('GET /cities with towns', () => {
  const town = (geonameId: number, name: string, more: Partial<TownRow> = {}): TownRow => ({
    geonameId, name, asciiName: name, aliases: [], admin: '', countryCode: 'US', lat: 40, lng: -90, population: 10_000,
    timeZone: 'America/Chicago', ...more,
  });
  let reset: () => Promise<void>;
  beforeAll(async () => {
    ({ reset } = await testDb());
    await loadTowns(
      db,
      [
        town(1, 'Springfield', { admin: 'Illinois', population: 114_000 }),
        town(2, 'Springfield', { admin: 'Missouri', population: 170_000 }),
        town(3, 'Springfield', { admin: 'Queensland', countryCode: 'AU', population: 30_000 }),
        town(4, 'Springfield Gardens', { population: 900_000 }),
        town(5, 'West Springfield', { population: 990_000 }),
        town(6, 'Zürich', { asciiName: 'Zurich', countryCode: 'CH', population: 341_730 }),
        town(7, 'Tokyo', { aliases: ['東京'], countryCode: 'JP', lat: 35.7, lng: 139.7, population: 9_700_000 }),
        town(8, 'Paris', { countryCode: 'FR', admin: 'Île-de-France', lat: 48.86, lng: 2.35, population: 800_000 }),
        town(9, 'Paris', { admin: 'Texas', population: 24_000 }),
        town(10, 'Cormeilles-en-Parisis', { countryCode: 'FR', admin: 'Île-de-France', population: 900_000 }),
        town(11, 'Washington', { aliases: ['D.C.'], admin: 'District of Columbia', population: 690_000 }),
        town(12, 'Washington', { admin: 'Utah', population: 24_000 }),
        town(13, 'Kollam', { countryCode: 'IN', admin: 'Kerala', population: 390_000 }),
        town(14, 'Kerala Bend', { population: 5_000 }),
        town(15, 'New Kerala', { population: 950_000 }),
        town(16, 'St. Louis', { admin: 'Missouri', population: 300_000 }),
        ...Array.from({ length: 80 }, (_, i) => town(100 + i, `Manytown ${i}`, { population: i })),
      ],
      '1',
    );
    return reset;
  });

  it('puts whole names first, then beginnings, then the rest, each with the largest first', async () => {
    const keys = ['springfield-2', 'springfield-1', 'springfield-3', 'springfield-gardens-4', 'west-springfield-5'];
    expect(await search({ q: 'springfield' })).toEqual(keys);
    const { json } = await callRoute(getCities, { query: { q: 'Springfield' } });
    expect((json as City[]).slice(0, 3).map(({ admin, countryName }) => [admin, countryName])).toEqual([
      ['Missouri', 'United States'], ['Illinois', 'United States'], ['Queensland', 'Australia'],
    ]);
  });

  it('finds each word by itself, in the name, state or country', async () => {
    for (const q of ['Paris France', 'paris, france', 'paris ile-de-france']) expect((await search({ q }))[0]).toBe('paris');
    expect(await search({ q: 'france paris' })).toContain('paris');
    expect(await search({ q: 'paris texas' })).toEqual(['paris-9']);
    for (const q of ['washington dc', 'Washington, D.C.', 'washington columbia']) expect(await search({ q })).toEqual(['washington-11']);
    for (const q of ['st louis', 'St. Louis', 'louis st']) expect(await search({ q })).toEqual(['st-louis-16']);
    expect(await search({ q: 'springfield illinois' })).toEqual(['springfield-1']);
    expect(await search({ q: 'paris nowhere' })).toEqual([]);
  });

  it('puts a name before other matches of its words', async () => {
    // The other one is larger and has both words.
    expect(await search({ q: 'paris france' })).toEqual(['paris', 'cormeilles-en-parisis-10']);
  });

  it('finds the towns of a state, the largest first, before those with its name inside theirs', async () => {
    const found = await search({ q: 'kerala' });
    expect(found.slice(0, 1)).toEqual(['kollam-13']);
    expect(found.indexOf('kerala-bend-14')).toBeLessThan(found.indexOf('new-kerala-15'));
    expect(found.at(-1)).toBe('new-kerala-15');
  });

  it('follows a change of the state', async () => {
    await db.update(cities).set({ admin: 'Zeeland' }).where(eq(cities.key, 'manytown-3-103'));
    expect(await search({ q: 'zeeland' })).toEqual(['manytown-3-103']);
  });

  it('finds names without accents and in other scripts, and towns by country', async () => {
    for (const q of ['zurich', 'ZÜRICH', 'Zür', 'switzerland']) expect(await search({ q })).toEqual(['zurich-6']);
    expect(await search({ q: '東京' })).toEqual(['tokyo']);
  });

  it('returns 30 towns at most for a search and 60 cities without one, the popular ones first', async () => {
    expect(await search({ q: 'manytown' })).toHaveLength(30);
    const all = await search({});
    expect(all).toHaveLength(60);
    expect(all.slice(0, 39).every((key) => !/-\d+$/.test(key))).toBe(true);
    expect(all[39]).toBe('west-springfield-5');
    expect(await findCities({ limit: 3 })).toHaveLength(3);
  });

  it('says whose estimate the cost is', async () => {
    const read = async (key: string) => (await callRoute(getCity, { params: { key } })).json.costFromCountry;
    expect(await read('zurich-6')).toBe(true);
    expect(await read('tokyo')).toBe(false);
  });
});

describe('GET /cities/:key', () => {
  it('returns the city or 404', async () => {
    expect((await callRoute(getCity, { params: { key: 'rome' } })).json.name).toBe('Rome');
    const missing = await callRoute(getCity, { params: { key: 'nope' } });
    expect(missing.status).toBe(404);
    expect(missing.json.error.code).toBe('NOT_FOUND');
  });
});

describe('GET /cities/:key/activities', () => {
  const list = async (key: string, query?: Record<string, string>) => {
    const { status, json } = await callRoute(getActivities, { params: { key }, query });
    return { status, names: status === 200 ? (json as Activity[]).map((activity) => activity.key).sort() : [] };
  };

  it('lists a city’s activities, with filters', async () => {
    expect((await list('rome')).names).toEqual(['act-rome-1', 'act-rome-2', 'act-rome-3', 'act-rome-4']);
    expect((await list('rome', { category: 'food' })).names).toEqual(['act-rome-3']);
    expect((await list('rome', { maxInr: '2400' })).names).toEqual(['act-rome-1', 'act-rome-4']);
    expect((await list('rome', { maxInr: '0' })).names).toEqual(['act-rome-4']);
    expect((await list('rome', { q: 'SUPPLI' })).names).toEqual(['act-rome-3']);
    expect((await list('rome', { q: '(' })).names).toEqual([]);
  });

  it('separates a city without activities from an unknown city', async () => {
    expect(await list('jaipur')).toEqual({ status: 200, names: [] });
    expect((await list('nope')).status).toBe(404);
  });

  it.each(['', '-1', '1.5', 'abc', '1e99'])('refuses maxInr %j', async (maxInr) => {
    expect((await list('rome', { maxInr })).status).toBe(400);
  });
});

describe('GET /health', () => {
  it('answers when the database does', async () => {
    expect(await callRoute(getHealth, {})).toMatchObject({ status: 200, json: { ok: true } });
  });
});

import { eq, like } from 'drizzle-orm';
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
import { loadCatalogue } from './load';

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
      description: expect.any(String),
      costLevel: 'moderate',
      dailyCostInr: 10500,
      popularity: 99,
    });
  });

  it('finds nothing, without failing, for symbols', async () => {
    for (const q of ['(', '%', '_', '\\', '％', '＼', "'"]) expect(await search({ q })).toEqual([]);
  });

  it('ignores case and accents', async () => {
    // The last one is "TÜRKİYE" typed with separate accent characters.
    for (const q of ['turkiye', 'TÜRKİYE', 'türkiye', ' Turkey ', 'TÜRKİYE'.normalize('NFD')]) {
      expect(await search({ q })).toEqual(['istanbul']);
    }
  });

  it('filters by region and cost', async () => {
    expect(await search({ region: 'Middle East' })).toEqual(['dubai', 'abu-dhabi']);
    expect(await search({ region: 'Europe', costLevel: 'budget' })).toEqual(['istanbul']);
    expect(await search({ region: 'Asia', q: 'japan' })).toEqual(['tokyo', 'kyoto', 'osaka']);
    expect((await callRoute(getCities, { query: { costLevel: 'cheap' } })).status).toBe(400);
  });
});

describe('GET /cities with a very large catalogue', () => {
  it('never sends more than 100 cities', async () => {
    const [sample] = await db.select().from(cities).limit(1);
    const many = Array.from({ length: 150 }, (_, i) => ({ ...sample, id: undefined, key: `extra-${i}`, popularity: 0 }));
    await db.insert(cities).values(many);
    try {
      const { json } = await callRoute(getCities, {});
      expect(json).toHaveLength(100);
    } finally {
      await db.delete(cities).where(like(cities.key, 'extra-%'));
    }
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

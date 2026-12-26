import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FairView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { dailyCredits, rateLimits, townTraits } from '../db/schema';
import { env } from '../env';
import { testDb } from '../testing';
import { groupTrip } from '../trips/testTrips';
import { fairApi } from './testApi';
import { pacing } from './traits';

const KEY = 'test-geoapify-key';
let db: Db;
let reset: () => Promise<void>;
type Group = Awaited<ReturnType<typeof groupTrip>>;
let g: Group;
let id: string;
let asked: URL[];
/** Peaks near Shimla and nowhere else, restaurants everywhere. */
let answers: (url: URL) => Response;

const features = (categories: string[], count = 1) =>
  Response.json({ features: Array.from({ length: count }, () => ({ properties: { categories } })) });
const isAt = (url: URL, lat: number) => url.searchParams.get('filter')!.includes(`,${lat},`);

beforeAll(async () => {
  ({ db, reset } = await testDb());
  pacing.gapMs = 0;
});
beforeEach(async () => {
  await reset();
  g = await groupTrip(db);
  id = g.trip.id;
  env().GEOAPIFY_API_KEY = KEY;
  asked = [];
  answers = (url) => {
    const wanted = url.searchParams.get('categories')!;
    if (wanted.startsWith('catering')) return features(['catering', 'catering.restaurant'], 12);
    if (wanted.startsWith('natural') && isAt(url, 31.1048)) return features(['natural', 'natural.mountain', 'natural.mountain.peak']);
    return features([]);
  };
  vi.stubGlobal('fetch', async (input: URL) => {
    asked.push(new URL(input));
    return answers(new URL(input));
  });
});
afterEach(() => {
  delete env().GEOAPIFY_API_KEY;
  vi.unstubAllGlobals();
});

const as = (who: 'owner' | 'editor' | 'viewer') => fairApi(g.ids[who]);
async function round(wishes = ['hills', 'food']): Promise<FairView> {
  await as('owner').basics(id, { startKey: 'delhi', days: 4 });
  await as('owner').answer(id, { budgetMinor: 2_000_000, currency: 'INR', wishes });
  await as('editor').answer(id, { budgetMinor: 3_111_100, currency: 'INR', wishes: ['food'] });
  await as('viewer').answer(id, { budgetMinor: 4_222_200, currency: 'INR', wishes: [] });
  await db.delete(rateLimits);
  const reply = await as('viewer').suggest(id);
  expect([reply.status, reply.json.error]).toEqual([200, undefined]);
  return reply.json;
}
const places = (view: FairView) => view.round!.places.map(({ key, matched }) => [key, matched]);

describe('wishes', () => {
  it('are matched from the places of each town, and the best matches come first', async () => {
    const view = await round();
    expect(places(view)[0]).toEqual(['shimla', 2]);
    expect(places(view).slice(1).every(([, matched]) => matched === 1)).toBe(true);
  });

  it('send the places service only positions, kinds and the key', async () => {
    await round();
    expect(asked.length).toBeGreaterThan(0);
    for (const url of asked) {
      expect(url.hostname).toBe('api.geoapify.com');
      expect([...url.searchParams.keys()].sort()).toEqual(
        expect.arrayContaining(['apiKey', 'bias', 'categories', 'filter', 'limit']),
      );
      expect(url.href).not.toMatch(/2000000|31111|42222|hills|budget/);
    }
    // Only what is wished for is asked for.
    expect(asked.some((url) => url.searchParams.get('categories')!.includes('heritage'))).toBe(false);
  });

  it('are asked for once for each town', async () => {
    await round();
    const first = asked.length;
    expect(places(await round())[0]).toEqual(['shimla', 2]);
    expect(asked.length).toBe(first);
    expect(await db.$count(townTraits)).toBeGreaterThan(0);
  });

  it.each([
    ['without a key', () => void delete env().GEOAPIFY_API_KEY],
    ['when the service fails', () => void (answers = () => new Response('no', { status: 500 }))],
    ['when the day’s credits are used', () => db.insert(dailyCredits).values({ day: new Date().toISOString().slice(0, 10), credits: 2_500 })],
  ])('are marked as not checked %s', async (_, spoil) => {
    await spoil();
    const view = await round();
    expect(view.round!.places.length).toBeGreaterThan(0);
    expect(view.round!.places.every(({ matched }) => matched === null)).toBe(true);
  });

  it('are not looked up when nobody has any', async () => {
    await as('owner').basics(id, { startKey: 'delhi', days: 4 });
    for (const who of ['owner', 'editor', 'viewer'] as const) {
      await as(who).answer(id, { budgetMinor: 2_000_000, currency: 'INR', wishes: [] });
    }
    await as('owner').suggest(id);
    expect(asked).toEqual([]);
  });
});

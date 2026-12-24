import { eq, like, sql } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as openCityRoute } from '@/app/api/v1/cities/[key]/places/route';
import { PATCH as updateCity } from '@/app/api/v1/admin/cities/[key]/route';
import type { CityPlaces } from '@/lib/domain/types';
import { loadCatalogue } from '../catalogue/load';
import type { Db } from '../db/client';
import { activities, cities, rateLimits, users } from '../db/schema';
import { callRoute, testDb } from '../testing';
import { findPhoto, findPhotos } from './photos';
import { addCityPhoto, addPlacePhotos } from './photoService';

// Written from the documentation of the MediaWiki and Wikibase APIs (`formatversion=2`).

const TOWER = { name: 'Old Tower', lat: 48.86, lng: 2.36, wikidataId: 'Q1' };
const TOWN = { name: 'Zurich', lat: 47.37, lng: 8.54 };
const LATER = () => AbortSignal.timeout(1_000);

const snak = (value: unknown, rank = 'normal') => ({ mainsnak: { snaktype: 'value', datavalue: { value } }, type: 'statement', rank });
const at = (latitude: number, longitude: number) => snak({ latitude, longitude, altitude: null, precision: 0.0001, globe: 'http://www.wikidata.org/entity/Q2' });
const entity = (id: string, P18: unknown[], P625: unknown[]) => ({ type: 'item', id, claims: { P18, P625 } });
const file = (name: string, more: object = {}, meta: object = {}) => ({
  pageid: 1, ns: 6, title: `File:${name}`,
  imageinfo: [
    {
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${encodeURIComponent(name)}/960px-x.jpg`, thumbwidth: 960, thumbheight: 640,
      url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${encodeURIComponent(name)}`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name)}`, mime: 'image/jpeg',
      extmetadata: {
        LicenseShortName: { value: 'CC BY-SA 4.0', source: 'commons-desc-page', hidden: '' },
        Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Ana" title="User:Ana">Ana &amp; Bo</a>', source: 'commons-desc-page' },
        ...meta,
      },
      ...more,
    },
  ],
});
const article = (title: string, lat: number, lon: number, more: object = {}) => ({
  pageid: 1, ns: 0, title, index: 1, pageimage: 'Town.jpg', coordinates: [{ lat, lon, primary: true, globe: 'earth' }], ...more,
});

interface Answers {
  entities?: Record<string, unknown>;
  articles?: unknown[];
  files?: unknown[];
}
/** A pretend Wikimedia. Gives the addresses that were asked. */
function wikimedia({ entities = {}, articles, files = [] }: Answers | Record<string, never>, answer?: () => unknown): URL[] {
  const asked: URL[] = [];
  vi.stubGlobal('fetch', async (input: URL) => {
    const url = new URL(input);
    asked.push(url);
    const special = await answer?.();
    if (special instanceof Response) return special;
    if (url.hostname === 'www.wikidata.org') return Response.json({ entities, success: 1 });
    if (url.hostname === 'en.wikipedia.org') return Response.json({ batchcomplete: true, ...(articles && { query: { pages: articles } }) });
    if (url.hostname === 'commons.wikimedia.org') return Response.json({ batchcomplete: true, query: { pages: files } });
    throw new Error(`Unexpected: ${url.hostname}`);
  });
  return asked;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('looking for a picture', () => {
  it('takes that of the Wikidata entry, with author and licence as plain text', async () => {
    const asked = wikimedia({ entities: { Q1: entity('Q1', [snak('old.jpg'), snak('tower_1.jpg', 'preferred')], [at(48.861, 2.361)]) }, files: [file('Tower 1.jpg')] });
    expect(await findPhoto(TOWER, LATER())).toEqual({
      url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Tower%201.jpg/960px-x.jpg', credit: 'Ana & Bo', licence: 'CC BY-SA 4.0',
    });
    expect(asked.map(({ searchParams }) => searchParams.get('ids') ?? searchParams.get('titles'))).toEqual(['Q1', 'File:Tower 1.jpg']);
  });

  it('else takes that of the article with the same name near there', async () => {
    const asked = wikimedia({
      articles: [article('Zürich Zoo', 47.38, 8.57), article('Zürich, Kansas', 39.2, -99.4), article('Zürich', 47.37, 8.54, { index: 3 })],
      files: [file('Town.jpg')],
    });
    expect(await findPhoto(TOWN, LATER())).toMatchObject({ credit: 'Ana & Bo' });
    expect(asked[0].searchParams.get('gsrsearch')).toBe('intitle:"Zurich" nearcoord:20km,47.37,8.54');
  });

  it.each([
    ['an entry that is far away', { entities: { Q1: entity('Q1', [snak('a.jpg')], [at(49.1, 2.36)]) }, files: [file('A.jpg')] }],
    ['an entry without a position', { entities: { Q1: entity('Q1', [snak('a.jpg')], []) }, files: [file('A.jpg')] }],
    ['an entry without a picture', { entities: { Q1: entity('Q1', [], [at(48.86, 2.36)]) } }],
    ['an unknown value', { entities: { Q1: entity('Q1', [{ mainsnak: { snaktype: 'somevalue' }, rank: 'normal' }], [at(48.86, 2.36)]) } }],
    ['no such entry', { entities: { Q1: { id: 'Q1', missing: '' } } }],
    ['a missing file', { entities: { Q1: entity('Q1', [snak('a.jpg')], [at(48.86, 2.36)]) }, files: [{ ns: 6, title: 'File:A.jpg', missing: true }] }],
  ])('finds nothing for %s', async (_, answers) => {
    wikimedia(answers);
    expect(await findPhoto(TOWER, LATER())).toBeNull();
  });

  it.each([[undefined], [[]], [[article('Zurich Airport', 47.37, 8.54)]], [[article('Zurich', 47.6, 8.54)]], [[{ ...article('Zurich', 47.37, 8.54), pageimage: undefined }]]])(
    'finds nothing among the articles %j',
    async (articles) => {
      const asked = wikimedia({ articles });
      expect(await findPhoto(TOWN, LATER())).toBeNull();
      expect(asked).toHaveLength(1);
    },
  );

  it.each([
    ['CC BY-NC 2.0', false], ['CC BY-ND 4.0', false], ['Fair use', false], ['GFDL', false], ['', false],
    ['CC BY 2.0 de', true], ['CC0', true], ['Public domain', true], ['CC BY-SA 3.0', true],
  ])('uses a picture under “%s”: %s', async (licence, isFree) => {
    wikimedia({ articles: [article('Zurich', 47.37, 8.54)], files: [file('Town.jpg', {}, { LicenseShortName: { value: licence } })] });
    expect((await findPhoto(TOWN, LATER())) !== null).toBe(isFree);
  });

  it('needs an author where the licence does, and a picture from Wikimedia', async () => {
    const use = async (more: object, meta: object) => {
      wikimedia({ articles: [article('Zurich', 47.37, 8.54)], files: [file('Town.jpg', more, meta)] });
      return findPhoto(TOWN, LATER());
    };
    const none = { Artist: undefined };
    expect(await use({}, none)).toBeNull();
    expect(await use({}, { ...none, LicenseShortName: { value: 'Public domain' } })).toMatchObject({ credit: 'Wikimedia Commons' });
    expect(await use({ mime: 'image/svg+xml' }, {})).toBeNull();
    expect(await use({ thumburl: 'https://elsewhere.example/a.jpg' }, {})).toBeNull();
    expect(await use({}, { Artist: { value: '<b>&lt;script&gt;</b>&#x1F600;<style>.a{}</style>' } })).toMatchObject({ credit: '<script> 😀' });
  });

  it('reads only the start of a huge author', async () => {
    const use = async (Artist: string) => {
      wikimedia({ articles: [article('Zurich', 47.37, 8.54)], files: [file('Town.jpg', {}, { Artist: { value: Artist } })] });
      return (await findPhoto(TOWN, LATER()))?.credit;
    };
    const start = performance.now();
    expect(await use(`Ana${'<style>'.repeat(60_000)}`)).toBe('Ana');
    expect(await use(`Ana ${'<'.repeat(400_000)}`)).toBe('Ana');
    expect(performance.now() - start).toBeLessThan(1_000);
    // The cut can be in the middle of a tag.
    expect(await use(`<b>Ana</b>${' '.repeat(4_980)}<a href="https://example.org/">Bo</a>`)).toBe('Ana');
  });

  it('asks about many places in few requests', async () => {
    const places = Array.from({ length: 60 }, (_, i) => ({ ...TOWER, wikidataId: `Q${i + 1}` }));
    const entities = Object.fromEntries(places.map(({ wikidataId: id }) => [id, entity(id, [snak(`${id}.jpg`)], [at(48.86, 2.36)])]));
    const asked = wikimedia({ entities, files: [file('Q1.jpg'), file('Q60.jpg')] });
    const photos = await findPhotos(places, LATER());
    expect(photos.map((photo) => photo !== null)).toEqual(places.map((_, i) => i === 0 || i === 59));
    expect(asked).toHaveLength(6);
  });

  it.each([
    ['an error', () => new Response('', { status: 503 })],
    ['a refusal', () => Response.json({ error: { code: 'maxlag', info: 'Waiting' } })],
    ['something else', () => Response.json([])],
  ])('fails after %s, which is not the same as finding nothing', async (_, answer) => {
    wikimedia({}, answer);
    await expect(findPhoto(TOWER, LATER())).rejects.toThrow();
    await expect(findPhoto(TOWN, LATER())).rejects.toThrow();
  });
});

describe('opening a city', () => {
  let db: Db;
  let reset: () => Promise<void>;
  let ana: string;
  let townId: string;
  beforeAll(async () => {
    ({ db, reset } = await testDb());
  });
  beforeEach(async () => {
    await reset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    [{ id: ana }] = await db.insert(users).values({ name: 'Ana', email: 'ana@example.test', role: 'admin', emailVerified: true }).returning();
    const [rome] = await db.select().from(cities).where(eq(cities.key, 'rome'));
    [{ id: townId }] = await db.insert(cities).values({ ...rome, id: undefined, key: 'town', name: 'Zurich', lat: 47.37, lng: 8.54, imageUrl: null }).returning();
  });
  const open = async (key = 'town'): Promise<CityPlaces> => (await callRoute(openCityRoute, { user: ana, method: 'POST', params: { key } })).json;
  const town = async () => (await db.select().from(cities).where(eq(cities.id, townId)))[0];
  const ZURICH = { articles: [article('Zürich', 47.37, 8.54)], files: [file('Town.jpg')] };

  it('stores the picture with its credit, and looks only once', async () => {
    const asked = wikimedia(ZURICH);
    const { city } = await open();
    expect(city).toMatchObject({ imageUrl: expect.stringContaining('upload.wikimedia.org'), imageCredit: 'Ana & Bo, CC BY-SA 4.0' });
    expect((await open()).city).toEqual(city);
    expect(asked).toHaveLength(2);
    expect(await town()).toMatchObject({ imageCredit: 'Ana & Bo', imageLicence: 'CC BY-SA 4.0' });
  });

  it('looks again only after 90 days when there was none', async () => {
    const asked = wikimedia({});
    expect((await open()).city).toMatchObject({ imageUrl: null, imageCredit: null });
    await db.update(cities).set({ imageCheckedAt: sql`now() - interval '88 days'` }).where(eq(cities.id, townId));
    await open();
    expect(asked).toHaveLength(1);
    await db.update(cities).set({ imageCheckedAt: sql`now() - interval '91 days'` }).where(eq(cities.id, townId));
    await open();
    expect(asked).toHaveLength(2);
  });

  it('answers without a picture after a failure, and tries again a day later', async () => {
    const asked = wikimedia({}, () => new Response('', { status: 500 }));
    expect((await open()).city.imageUrl).toBeNull();
    await open();
    expect(asked).toHaveLength(1);
    await db.update(cities).set({ imageCheckedAt: sql`${cities.imageCheckedAt} - interval '25 hours'` }).where(eq(cities.id, townId));
    wikimedia(ZURICH);
    expect((await open()).city.imageUrl).not.toBeNull();
  });

  it('waits 3 seconds at most', async () => {
    vi.stubGlobal('fetch', (_: URL, { signal }: RequestInit) => new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(signal!.reason))));
    const start = Date.now();
    expect((await open()).city.imageUrl).toBeNull();
    expect(Date.now() - start).toBeLessThan(3_900);
  });

  it('keeps pictures that are there, and leaves cities alone that an admin edited', async () => {
    const asked = wikimedia(ZURICH);
    const before = await db.select().from(cities).where(eq(cities.key, 'rome'));
    await open('rome');
    await db.update(cities).set({ adminEditedAt: sql`now()` }).where(eq(cities.id, townId));
    await open();
    expect(asked).toHaveLength(0);
    expect(await db.select().from(cities).where(eq(cities.key, 'rome'))).toEqual(before);
  });

  it('keeps a found picture when the catalogue is loaded again', async () => {
    wikimedia(ZURICH);
    const [own] = await db.select().from(cities).where(sql`${cities.imageUrl} is null and ${cities.id} <> ${townId}`).limit(1);
    const found = { imageUrl: 'https://upload.wikimedia.org/a.jpg', imageCredit: 'Ana', imageLicence: 'CC0' };
    await db.update(cities).set(found).where(eq(cities.id, own.id));
    await loadCatalogue(db);
    expect((await db.select().from(cities).where(eq(cities.id, own.id)))[0]).toMatchObject(found);
  });

  it('drops the credit when an admin chooses another picture', async () => {
    wikimedia(ZURICH);
    const { city } = await open();
    const edit = (body: object) => callRoute(updateCity, { user: ana, method: 'PATCH', params: { key: 'town' }, body });
    expect((await edit({ imageUrl: city.imageUrl, name: 'Zürich' })).status).toBe(200);
    expect((await town()).imageCredit).toBe('Ana & Bo');
    await edit({ imageUrl: 'https://img.example/a.jpg' });
    expect(await town()).toMatchObject({ imageUrl: 'https://img.example/a.jpg', imageCredit: null, imageLicence: null });
  });

  it('looks for none for someone who has not confirmed their email', async () => {
    const [{ id: eve }] = await db.insert(users).values({ name: 'Eve', email: 'eve@example.test' }).returning();
    const asked = wikimedia(ZURICH);
    await callRoute(openCityRoute, { user: eve, method: 'POST', params: { key: 'town' } });
    expect(asked).toHaveLength(0);
    expect((await open()).city.imageUrl).not.toBeNull();
  });

  describe('limits', () => {
    const addTowns = async (count: number) => {
      const row = { ...(await town()), id: undefined, imageCheckedAt: null };
      const keys = Array.from({ length: count }, (_, i) => `town-${i}`);
      const rows = await db.insert(cities).values(keys.map((key) => ({ ...row, key }))).returning({ id: cities.id });
      return rows.map(({ id }) => id);
    };
    const addPlace = (cityId: string, i: number) =>
      db.insert(activities).values({
        cityId, key: `p-${i}`, name: 'Tower', placeId: '1', wikidataId: 'Q1', category: 'other', description: '', durationMin: 60, source: 'geoapify', lat: 48.86, lng: 2.36,
      });

    it('stops at 50 a day for each person, for cities and places together, and leaves the rest for others', async () => {
      const asked = wikimedia({});
      const ids = await addTowns(51);
      for (const id of ids.slice(0, 49)) await addCityPhoto(id, 'ana');
      await addPlace(ids[0], 0);
      await addPlacePhotos(ids[0], 'ana');
      expect(asked).toHaveLength(50);
      await addPlace(ids[1], 1);
      await addPlacePhotos(ids[1], 'ana');
      await addCityPhoto(ids[50], 'ana');
      expect(asked).toHaveLength(50);
      await addCityPhoto(ids[50], 'ben');
      await addPlacePhotos(ids[1], 'ben');
      expect(asked).toHaveLength(52);
    });

    it('stops at 1,500 a day for everybody together', async () => {
      const asked = wikimedia({});
      const [first, second, third] = await addTowns(3);
      await addCityPhoto(first, 'ana');
      await db.update(rateLimits).set({ count: 1_499 }).where(like(rateLimits.key, 'photos-all:%'));
      await addCityPhoto(second, 'ben');
      await addCityPhoto(third, 'cy');
      expect(asked).toHaveLength(2);
    });

    it('does not count what needs no question', async () => {
      const asked = wikimedia({});
      for (let i = 0; i < 60; i++) await addCityPhoto(townId, 'ana');
      const [other] = await addTowns(1);
      await addCityPhoto(other, 'ana');
      expect(asked).toHaveLength(2);
    });
  });

  it('looks for pictures of places after the reply', async () => {
    const place = { cityId: townId, category: 'other', description: '', durationMin: 60, source: 'geoapify', lat: 48.86, lng: 2.36 } as const;
    await db.insert(activities).values([
      { ...place, key: 'p1', name: 'Tower', placeId: '1', wikidataId: 'Q1' },
      { ...place, key: 'p2', name: 'Café', placeId: '2' },
    ]);
    const asked = wikimedia({ entities: { Q1: entity('Q1', [snak('Tower.jpg')], [at(48.86, 2.36)]) }, files: [file('Tower.jpg')] });
    expect((await open()).activities.map(({ imageUrl }) => imageUrl)).toEqual([null, null]);
    expect((await open()).activities.map(({ imageCredit }) => imageCredit)).toEqual([null, 'Ana & Bo, CC BY-SA 4.0']);
    expect(asked.filter(({ hostname }) => hostname === 'www.wikidata.org')).toHaveLength(1);
  });
});

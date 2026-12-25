import { readFileSync } from 'node:fs';
import { eq, inArray, sql, TransactionRollbackError } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CITIES } from '@/lib/data/cities';
import { COUNTRIES } from '@/lib/data/countries';
import { deleteCity, updateCity } from '../admin/cities';
import type { Db } from '../db/client';
import { cities, itineraries } from '../db/schema';
import { testDb } from '../testing';
import { loadCatalogue } from './load';
import { loadTowns, parseTown, readTowns, TOWNS_FILE, townKey } from './towns';

let db: Db;
let reset: () => Promise<void>;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(() => reset());

const LINES = [
  '3169070\tRome\t\tLazio\tIT\t41.89193\t12.51133\t2318895\tEurope/Rome\tRoma,Рим',
  '4219762\tRome\t\tGeorgia\tUS\t34.25704\t-85.16467\t36323\tAmerica/New_York\t',
  '1278985\tAlappuzha\t\tKerala\tIN\t9.49004\t76.3264\t240991\tAsia/Kolkata\tAlleppey',
  '3169071\tRoma Vecchia\t\tLazio\tIT\t41.8\t12.5\t6000\tEurope/Rome\t',
  '2657896\tZürich\tZurich\tZurich\tCH\t47.36667\t8.55\t341730\tEurope/Zurich\t苏黎世',
  '2657970\tWinterthur\t\tZurich\tCH\t47.50564\t8.72413\t91908\tEurope/Zurich\t',
];
const load = (lines = LINES, version = '1') => loadTowns(db, lines.map(parseTown), version);
const find = async (key: string) => (await db.select().from(cities).where(eq(cities.key, key))).at(0);
const everything = () => db.select().from(cities).orderBy(cities.key);

describe('loadTowns', () => {
  it('adds towns with the values of their country', async () => {
    expect(await load()).toEqual({ added: 4, matched: 2 });
    expect(await find('zurich-2657896')).toMatchObject({
      name: 'Zürich', aliases: ['苏黎世'], admin: 'Zurich', countryName: 'Switzerland', countryCode: 'CH', region: 'Europe',
      timeZone: 'Europe/Zurich', population: 341730, geonameId: 2657896, description: '', imageUrl: null, popularity: 0,
      costLevel: COUNTRIES.CH.costLevel, dailyCostInr: COUNTRIES.CH.dailyCostInr, search: '\nzurich\n苏黎世\n\tzurich\n\tswitzerland\n',
    });
    expect(await find('rome-4219762')).toMatchObject({ admin: 'Georgia' });
  });

  it('links a city that is there already, by name or other name, and adds no second one', async () => {
    const before = (await find('rome'))!;
    await load();
    expect(await find('rome')).toEqual({
      ...before, geonameId: 3169070, timeZone: 'Europe/Rome', admin: 'Lazio', population: 2318895, aliases: ['Roma', 'Рим'],
      search: '\nrome\nroma\nрим\n\tlazio\n\titaly\n',
    });
    expect(await find('alleppey')).toMatchObject({ name: 'Alleppey', geonameId: 1278985, aliases: ['Alappuzha'] });
    expect(await find('rome-3169070')).toBeUndefined();
    expect(await find('alappuzha-1278985')).toBeUndefined();
  });

  it('changes nothing when repeated, also after the catalogue is loaded again', async () => {
    await load();
    const before = await everything();
    expect(await load()).toEqual({ added: 0, matched: 0 });
    expect(await load(LINES, '2')).toEqual({ added: 0, matched: 0 });
    await loadCatalogue(db);
    expect(await everything()).toEqual(before);
  });

  it('updates towns from a new version under the same key, but only then', async () => {
    await load();
    const lines = LINES.map((line) => line.replace('Winterthur\t\tZurich', 'Winterthur ZH\t\tZH'));
    await load(lines);
    expect(await find('winterthur-2657970')).toMatchObject({ name: 'Winterthur' });
    await load(lines, '2');
    expect(await find('winterthur-2657970')).toMatchObject({ name: 'Winterthur ZH', admin: 'ZH' });
  });

  it('leaves alone what admins edited or deleted', async () => {
    await updateCity('rome', { description: 'Edited' });
    await db.delete(itineraries); // one of them visits Alleppey
    await deleteCity('alleppey');
    await load();
    await updateCity('zurich-2657896', { dailyCostInr: 1 });
    await deleteCity('winterthur-2657970');
    await load(LINES, '2');
    expect(await find('rome')).toMatchObject({ description: 'Edited', aliases: ['Roma'], timeZone: 'Europe/Rome' });
    expect(await find('zurich-2657896')).toMatchObject({ dailyCostInr: 1 });
    const gone = ['alleppey', 'alappuzha-1278985', 'winterthur-2657970'];
    expect(await db.$count(cities, inArray(cities.key, gone))).toBe(0);
  });

  it('never takes an area for a town, and keeps the town', async () => {
    const mormugao = '1263494\tMormugao\t\tGoa\tIN\t15.38914\t73.81491\t102345\tAsia/Kolkata\tGoa,Marmagao';
    const areas = ['north-goa', 'south-goa', 'bali', 'nusa-penida'];
    const inAreas = [
      ...areas.map((key, i) => {
        const { name, countryCode, lat, lng, timeZone } = CITIES.find((city) => city.key === key)!;
        return `${900 + i}\t${name}\t\t\t${countryCode}\t${lat}\t${lng}\t7000\t${timeZone}\t`;
      }),
      mormugao,
    ];
    const before = await Promise.all(areas.map(find));
    expect(await load(inAreas)).toEqual({ added: 5, matched: 0 });
    expect(await Promise.all(areas.map(find))).toEqual(before);
    expect(await find('mormugao-1263494')).toMatchObject({ name: 'Mormugao', admin: 'Goa' });
  });

  it('adds no town named like another name of a city beside it, now or in a later version', async () => {
    const delhi = '1273294\tDelhi\t\tDelhi\tIN\t28.65195\t77.23149\t11034555\tAsia/Kolkata\tNew Delhi';
    const newDelhi = '1261481\tNew Delhi\t\tDelhi\tIN\t28.62137\t77.2148\t317797\tAsia/Kolkata\t';
    const farAway = '77\tNew Delhi\t\tKerala\tIN\t9.5\t76.9\t6000\tAsia/Kolkata\t';
    expect(await load([newDelhi, delhi, farAway])).toEqual({ added: 1, matched: 1 });
    expect(await find('delhi')).toMatchObject({ geonameId: 1273294, population: 11034555 });
    expect(await load([newDelhi, delhi, farAway], '2')).toEqual({ added: 0, matched: 0 });
    expect(await find('new-delhi-1261481')).toBeUndefined();
    expect(await find('new-delhi-77')).toBeDefined();
  });

  it('links the cities first, so that adding one to a trip need not wait for the towns', async () => {
    const rome = (await find('rome'))!;
    let loading: Promise<unknown> | undefined;
    const blocking = db.transaction(async (other) => {
      // The load has to wait for this one when it adds Zürich.
      await other.insert(cities).values({ ...rome, id: undefined, key: 'other', geonameId: 2657896 });
      loading = load();
      await vi.waitFor(async () => expect(await find('rome')).toMatchObject({ geonameId: 3169070 }), 5_000);
      expect(await find('winterthur-2657970')).toBeUndefined();
      // What a new stop does to its city.
      await db.transaction(async (tx) => {
        await tx.execute(sql`set local lock_timeout = '1s'`);
        await tx.select().from(cities).where(eq(cities.key, 'rome')).for('key share');
      });
      other.rollback();
    });
    await expect(blocking).rejects.toThrow(TransactionRollbackError);
    expect(await loading).toEqual({ added: 4, matched: 2 });
  });

  it('adds no towns when it fails, and all of them the next time', async () => {
    const count = await db.$count(cities);
    const twice = [...LINES, LINES[4]];
    await expect(load(twice)).rejects.toThrow();
    expect(await db.$count(cities)).toBe(count);
    expect(await load()).toEqual({ added: 4, matched: 0 });
    expect(await load()).toEqual({ added: 0, matched: 0 });
  });
});

describe('parseTown', () => {
  it.each([
    ['too few columns', '1\tA'],
    ['a position off the map', LINES[0].replace('41.89193', '141')],
    ['an unknown country', LINES[0].replace('\tIT\t', '\tXX\t')],
    ['a name of an object’s own parts', LINES[0].replace('\tIT\t', '\tconstructor\t')],
    ['an unknown time zone', LINES[0].replace('Europe/Rome', 'Europe/Nowhere')],
    ['markup', LINES[0].replace('Lazio', '<b>')],
    ['a population that is no number', LINES[0].replace('2318895', '1e9')],
  ])('refuses %s', (_, line) => {
    expect(() => parseTown(line)).toThrow('Not a town');
  });
});

describe('the town file', () => {
  it('has the world’s towns, each once, in known countries', () => {
    const towns = [...readTowns(readFileSync(TOWNS_FILE))]; // `parseTown` checks the countries
    expect(towns.length).toBeGreaterThan(60_000);
    expect(new Set(towns.map(({ geonameId }) => geonameId)).size).toBe(towns.length);
    for (const town of towns) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(townKey(town))) expect.fail(townKey(town));
    expect(towns.find(({ name }) => name === 'Tokyo')!.aliases).toContain('東京');
  });

  it('gives every hand-written city a time zone, in the file or by hand', async () => {
    await loadTowns(db, readTowns(readFileSync(TOWNS_FILE)), 'file');
    const without = await db.select({ key: cities.key }).from(cities).where(sql`${cities.timeZone} is null`);
    expect(without).toEqual([]);
    expect(await db.$count(cities, inArray(cities.key, CITIES.map(({ key }) => key)))).toBe(CITIES.length);
    expect(await find('north-goa')).toMatchObject({ geonameId: null, aliases: ['Goa'], population: 818_000 });
    expect(await find('mormugao-1263494')).toBeDefined();
    expect(await find('new-delhi-1261481')).toBeUndefined();
  }, 120_000);
});

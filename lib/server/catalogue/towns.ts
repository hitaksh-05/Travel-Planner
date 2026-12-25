import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { CITIES } from '@/lib/data/cities';
import { COUNTRIES } from '@/lib/data/countries';
import type { Db, Tx } from '../db/client';
import { catalogueDeletions, cities, loadedData } from '../db/schema';
import { holdDeletions } from './load';

/** Made by `scripts/buildTowns.ts`. One town per line, as `parseTown` reads it. */
export const TOWNS_FILE = path.join(import.meta.dirname, '../../data/towns.tsv.gz');
export const MAX_ALIASES = 15;

const BATCH = 2_000;
/** What admins may enter for one city. */
const MAX_CITY_ALIASES = 20;
/** A town this near to a city of the same name and country is that city. */
const SAME_PLACE_KM = 30;

export interface TownRow {
  geonameId: number;
  name: string;
  /** The name in plain letters, for the key. */
  asciiName: string;
  /** Other names that search should find. */
  aliases: string[];
  /** State or province, or empty. */
  admin: string;
  countryCode: string;
  lat: number;
  lng: number;
  population: number;
  timeZone: string;
}

const zones = new Map<string, boolean>();
function isTimeZone(name: string): boolean {
  let known = zones.get(name);
  if (known === undefined) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: name });
      known = true;
    } catch {
      known = false;
    }
    zones.set(name, known);
  }
  return known;
}

/** Throws if anything is not as it should be: the data comes from outside. */
export function parseTown(line: string): TownRow {
  const columns = line.split('\t');
  const [id, name, asciiName, admin, countryCode, lat, lng, population, timeZone, aliases] = columns;
  const number = (text: string, min: number, max: number): boolean =>
    /^-?\d+(\.\d+)?$/.test(text) && Number(text) >= min && Number(text) <= max;
  const isName = (text: string) => text.length <= 100 && !/[\p{Cc}<>]/u.test(text);
  const names = aliases ? aliases.split(',') : [];
  const valid =
    columns.length === 10 &&
    /^[1-9]\d{0,8}$/.test(id) &&
    name !== '' &&
    [name, asciiName, admin].every(isName) &&
    Object.hasOwn(COUNTRIES, countryCode) &&
    number(lat, -90, 90) &&
    number(lng, -180, 180) &&
    /^\d{1,9}$/.test(population) &&
    isTimeZone(timeZone) &&
    names.length <= MAX_ALIASES &&
    names.every((alias) => alias !== '' && isName(alias));
  if (!valid) throw new Error(`Not a town: ${JSON.stringify(line.slice(0, 200))}`);
  return {
    geonameId: Number(id),
    name,
    asciiName: asciiName || name,
    aliases: names,
    admin,
    countryCode,
    lat: Number(lat),
    lng: Number(lng),
    population: Number(population),
    timeZone,
  };
}

/** For comparing names: without case and accents. */
export const plainName = (name: string): string =>
  name.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase().trim();

export function townKey({ asciiName, geonameId }: Pick<TownRow, 'asciiName' | 'geonameId'>): string {
  const slug = plainName(asciiName).replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, '');
  return `${slug || 'town'}-${geonameId}`;
}

function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

interface KnownCity {
  /** Null for one that an admin deleted. */
  id: string | null;
  /** Its number, if it was found among the towns before. */
  geonameId: number | null;
  /** To find it by. */
  names: string[];
  /** Its own names, without those that came from a town. */
  ownNames: string[];
  countryCode: string;
  lat: number;
  lng: number;
}

/**
 * Finds the cities that are towns in the list as well. Each gets the largest
 * town that fits and is not `taken`. `covered` are the towns that must not be
 * added beside them.
 */
function matchCities(
  known: KnownCity[],
  towns: TownRow[],
  taken: { has(geonameId: number): boolean },
): { matches: Map<KnownCity, TownRow>; covered: Set<number> } {
  const byCountry = Map.groupBy(known, ({ countryCode }) => countryCode);
  const matches = new Map<KnownCity, TownRow>();
  const covered = new Set<number>();
  for (const town of towns) {
    const near = byCountry.get(town.countryCode)?.filter((city) => kmBetween(city, town) <= SAME_PLACE_KM) ?? [];
    if (near.length === 0) continue;
    const name = plainName(town.name);
    const names = new Set([name, ...[town.asciiName, ...town.aliases].map(plainName)]);
    for (const city of near) {
      if (city.ownNames.includes(name)) covered.add(town.geonameId);
      if (city.geonameId !== null || taken.has(town.geonameId) || !city.names.some((each) => names.has(each))) continue;
      const best = matches.get(city);
      if (!best || town.population > best.population) matches.set(city, town);
    }
  }
  for (const town of matches.values()) covered.add(town.geonameId);
  return { matches, covered };
}

const CURATED = new Map(CITIES.map((city) => [city.key, city]));

/** Gives cities that are towns as well the town's number, time zone and other names. */
async function linkCities(tx: Tx, rows: TownRow[]) {
  const present = await tx
    .select({
      id: cities.id,
      key: cities.key,
      name: cities.name,
      aliases: cities.aliases,
      countryCode: cities.countryCode,
      lat: cities.lat,
      lng: cities.lng,
      geonameId: cities.geonameId,
      adminEditedAt: cities.adminEditedAt,
    })
    .from(cities);
  const presentKeys = new Set(present.map(({ key }) => key));
  const deletedKeys = new Set(
    (await tx.select().from(catalogueDeletions).where(eq(catalogueDeletions.kind, 'city'))).map(({ key }) => key),
  );
  const deletedIds = new Set([...deletedKeys].flatMap((key) => key.match(/-(\d+)$/)?.[1] ?? []).map(Number));
  const linked = new Map(present.flatMap((city) => (city.geonameId === null ? [] : [[city.geonameId, city] as const])));

  const towns = rows.filter(({ geonameId }) => !deletedIds.has(geonameId));
  const known = [
    ...present.filter(({ key, geonameId }) => !isFromList(key, geonameId)),
    ...CITIES.filter(({ key }) => deletedKeys.has(key) && !presentKeys.has(key)).map((city) => ({ ...city, id: null, geonameId: null })),
  ].flatMap(({ id, key, geonameId, name, aliases, countryCode, lat, lng }): KnownCity[] => {
    const curated = CURATED.get(key);
    if (curated?.area) return [];
    return [
      {
        id, geonameId, countryCode, lat, lng,
        names: [name, ...aliases].map(plainName),
        ownNames: [name, ...(curated?.aliases ?? aliases)].map(plainName),
      },
    ];
  });
  const { matches, covered } = matchCities(known, towns, linked);

  let matched = 0;
  for (const [{ id }, town] of matches) {
    if (!id) continue;
    const { geonameId, timeZone, admin, population } = town;
    // One town can fit two cities. The first one gets it.
    if (linked.has(geonameId)) continue;
    const city = present.find((each) => each.id === id)!;
    linked.set(geonameId, city);
    await tx.update(cities).set({ geonameId, timeZone, admin, population }).where(eq(cities.id, id));
    await tx
      .update(cities)
      .set({ aliases: mergeAliases(city, town) })
      .where(and(eq(cities.id, id), isNull(cities.adminEditedAt)));
    matched++;
  }
  return { towns, linked, covered, presentKeys, matched };
}

/** Whether a city was made here from the town of that number. */
const isFromList = (key: string, geonameId: number | null): boolean => geonameId !== null && key.endsWith(`-${geonameId}`);

/**
 * Adds the towns, or updates those from an earlier version, unless `version` was
 * loaded last. A city that is there already is linked to its town instead of
 * getting a second entry. What admins edited or deleted stays that way, and
 * nothing is ever deleted here.
 */
export async function loadTowns(
  db: Db,
  rows: Iterable<TownRow>,
  version: string,
): Promise<{ added: number; matched: number }> {
  /** Does nothing if this version is there. Loads and admin deletions take turns. */
  const unlessLoaded = <T>(work: (tx: Tx) => Promise<T>): Promise<T | undefined> =>
    db.transaction(async (tx) => {
      await holdDeletions(tx);
      const [loaded] = await tx.select().from(loadedData).where(eq(loadedData.name, 'towns'));
      return loaded?.version === version ? undefined : work(tx);
    });

  // Linking locks those cities, so that no trip can add them, and adding the
  // towns takes a while. So the links are saved first. If the rest fails, the
  // next load goes on from there.
  let all: TownRow[] = [];
  const first = await unlessLoaded((tx) => linkCities(tx, (all = [...rows])));
  const second = first && (await unlessLoaded((tx) => addTowns(tx, all, version)));
  return { added: second?.added ?? 0, matched: (first?.matched ?? 0) + (second?.matched ?? 0) };
}

async function addTowns(tx: Tx, rows: TownRow[], version: string): Promise<{ added: number; matched: number }> {
  // Again, for what admins changed in between. Mostly there is nothing left to link.
  const { towns, linked, covered, presentKeys, matched } = await linkCities(tx, rows);
  let added = 0;
  const values = towns.flatMap((town) => {
    const city = linked.get(town.geonameId);
    if (!city && covered.has(town.geonameId)) return [];
    // An admin's, or one that was matched to a town: only rows made here are updated here.
    if (city && (city.adminEditedAt || !isFromList(city.key, town.geonameId))) return [];
    const key = city?.key ?? townKey(town);
    if (!city && presentKeys.has(key)) return [];
    if (!city) added++;
    const { name: countryName, ...country } = COUNTRIES[town.countryCode];
    const { geonameId, name, aliases, admin, countryCode, lat, lng, population, timeZone } = town;
    return [
      {
        key, geonameId, name, aliases, admin, countryCode, countryName, lat, lng, population, timeZone,
        description: '', imageUrl: null, ...country,
      },
    ];
  });
  for (let i = 0; i < values.length; i += BATCH) {
    await tx
      .insert(cities)
      .values(values.slice(i, i + BATCH))
      .onConflictDoUpdate({ target: cities.geonameId, set: TOWN_VALUES, setWhere: isNull(cities.adminEditedAt) });
  }
  await tx
    .insert(loadedData)
    .values({ name: 'towns', version })
    .onConflictDoUpdate({ target: loadedData.name, set: { version } });
  return { added, matched };
}

/** For an upsert: what a new version of the towns changes. */
const TOWN_VALUES = {
  name: sql`excluded.name`,
  aliases: sql`excluded.aliases`,
  admin: sql`excluded.admin`,
  countryName: sql`excluded.country_name`,
  region: sql`excluded.region`,
  lat: sql`excluded.lat`,
  lng: sql`excluded.lng`,
  population: sql`excluded.population`,
  timeZone: sql`excluded.time_zone`,
  costLevel: sql`excluded.cost_level`,
  dailyCostInr: sql`excluded.daily_cost_inr`,
};

/** The city's own first. */
function mergeAliases(city: { name: string; aliases: string[] }, town: TownRow): string[] {
  const seen = new Set([city.name, ...city.aliases].map(plainName));
  const more = [town.name, ...town.aliases].filter((name) => {
    const plain = plainName(name);
    return !seen.has(plain) && seen.add(plain);
  });
  return [...city.aliases, ...more].slice(0, Math.max(MAX_CITY_ALIASES, city.aliases.length));
}

export function* readTowns(file: Buffer): Generator<TownRow> {
  for (const line of gunzipSync(file).toString('utf8').split('\n')) yield parseTown(line);
}

/** Loads the file in `lib/data`, if it or the country values have changed since the last time. */
export async function loadTownFile(db: Db): Promise<{ added: number; matched: number }> {
  const file = readFileSync(TOWNS_FILE);
  const version = createHash('sha256').update(file).update(JSON.stringify(COUNTRIES)).digest('hex');
  return loadTowns(db, readTowns(file), version);
}

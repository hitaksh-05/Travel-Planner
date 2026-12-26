import { setTimeout as sleep } from 'node:timers/promises';
import { inArray, sql } from 'drizzle-orm';
import type { Wish } from '@/lib/domain/fair';
import { getDb } from '../db/client';
import { cities, townTraits } from '../db/schema';
import { env } from '../env';
import { describeError, logger } from '../logger';
import { fetchKindsNear, type KindList } from '../places/geoapify';
import { spendCredits } from '../places/queries';
import type { Visitor } from '../places/service';
import { isAllowed } from '../rateLimit';

/** How many places are looked at for the wishes. */
export const PLACES_LOOKED_AT = 12;
/** Of the day's 3,000. The rest stays for cities that people open. */
const MAX_CREDITS_A_DAY = 2_000;
const ROUNDS = { max: 10, windowSec: 24 * 60 * 60 };
const ROUNDS_PER_NETWORK = { max: 30, windowSec: 24 * 60 * 60 };
/** What is not answered by then stays unchecked. */
const TIMEOUT_MS = 12_000;
/** The free plan answers about 5 requests a second. */
export const pacing = { gapMs: 220 };
const KEPT_DAYS = 90;

interface Rule {
  kinds: string[];
  atLeast: number;
}

/** Each is one request. `traits`: which wishes it can answer, and with what. */
const LISTS: (KindList & { name: string; traits: Partial<Record<Wish, Rule>> })[] = [
  {
    name: 'food',
    categories: 'catering.restaurant',
    limit: 20,
    radiusM: 10_000,
    traits: { food: { kinds: ['catering.restaurant'], atLeast: 10 } },
  },
  {
    name: 'sights',
    categories: 'heritage,tourism.sights,religion.place_of_worship',
    limit: 60,
    radiusM: 10_000,
    traits: {
      heritage: { kinds: ['heritage', 'tourism.sights.castle', 'tourism.sights.fort', 'tourism.sights.ruines'], atLeast: 2 },
      spiritual: { kinds: ['religion.place_of_worship', 'tourism.sights.place_of_worship'], atLeast: 8 },
    },
  },
  {
    name: 'city',
    categories: 'commercial.shopping_mall,entertainment.cinema,adult.nightclub',
    limit: 20,
    radiusM: 10_000,
    traits: { city: { kinds: ['commercial.shopping_mall', 'entertainment.cinema', 'adult.nightclub'], atLeast: 3 } },
  },
  {
    name: 'outdoors',
    categories:
      'natural,beach,national_park,leisure.park.nature_reserve,camping,entertainment.theme_park,entertainment.water_park',
    limit: 60,
    radiusM: 20_000,
    traits: {
      nature: { kinds: ['natural.forest', 'natural.water', 'national_park', 'leisure.park.nature_reserve'], atLeast: 1 },
      hills: { kinds: ['natural.mountain'], atLeast: 1 },
      beach: { kinds: ['beach'], atLeast: 1 },
      adventure: { kinds: ['camping', 'entertainment.theme_park', 'entertainment.water_park'], atLeast: 1 },
    },
  },
];

const has = (place: string[], kinds: string[]) => place.some((each) => kinds.some((kind) => each === kind || each.startsWith(`${kind}.`)));

/** Which wishes the places of one list answer. */
const answered = (places: string[][], traits: Partial<Record<Wish, Rule>>): string[] =>
  Object.entries(traits).flatMap(([wish, { kinds, atLeast }]) =>
    places.filter((place) => has(place, kinds)).length >= atLeast ? [wish] : [],
  );

interface Known {
  id: string;
  key: string;
  lat: number;
  lng: number;
  checked: string[];
  traits: string[];
}

/** Those of the towns, with what is still fresh of what was looked up before. */
async function findKnown(keys: string[]): Promise<Known[]> {
  const fresh = sql`${townTraits.checkedAt} > now() - make_interval(days => ${KEPT_DAYS})`;
  const rows = await getDb()
    .select({
      id: cities.id,
      key: cities.key,
      lat: cities.lat,
      lng: cities.lng,
      checked: sql<string[] | null>`case when ${fresh} then ${townTraits.checked} end`,
      traits: sql<string[] | null>`case when ${fresh} then ${townTraits.traits} end`,
    })
    .from(cities)
    .leftJoin(townTraits, sql`${townTraits.cityId} = ${cities.id}`)
    .where(inArray(cities.key, keys));
  return rows.map((row) => ({ ...row, checked: row.checked ?? [], traits: row.traits ?? [] }));
}

/** Asks for the lists that are missing, within the daily limits, and saves what came. */
async function lookUp(towns: Known[], lists: typeof LISTS, visitor: Visitor): Promise<void> {
  const missing = towns.flatMap((town) => lists.filter(({ name }) => !town.checked.includes(name)).map((list) => ({ town, list })));
  if (missing.length === 0 || !env().GEOAPIFY_API_KEY || !visitor.emailConfirmed) return;
  if (!(await isAllowed('group-lookups', visitor.id, ROUNDS))) return;
  if (!(await isAllowed('group-lookups-network', visitor.network, ROUNDS_PER_NETWORK))) return;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const requests: Promise<void>[] = [];
  const changed = new Set<Known>();
  for (const { town, list } of missing) {
    if (signal.aborted || !(await spendCredits(Math.ceil(list.limit / 20), MAX_CREDITS_A_DAY))) break;
    requests.push(
      fetchKindsNear(list, town, signal).then(
        (places) => {
          town.checked.push(list.name);
          town.traits.push(...answered(places, list.traits));
          changed.add(town);
        },
        (error) => logger.warn('wish_lookup_failed', { error: describeError(error) }),
      ),
    );
    await sleep(pacing.gapMs);
  }
  await Promise.all(requests);
  if (changed.size === 0) return;
  await getDb()
    .insert(townTraits)
    .values([...changed].map(({ id, checked, traits }) => ({ cityId: id, checked, traits })))
    .onConflictDoUpdate({
      target: townTraits.cityId,
      set: { checked: sql`excluded.checked`, traits: sql`excluded.traits`, checkedAt: sql`now()` },
    });
}

/** How many of the wishes each town answers. A town that could not be checked for all of them is left out. */
export async function matchWishes(
  places: { key: string }[],
  wishes: Wish[],
  visitor: Visitor,
): Promise<Map<string, number>> {
  const lists = LISTS.filter(({ traits }) => wishes.some((wish) => wish in traits));
  if (lists.length === 0 || places.length === 0) return new Map();
  const towns = await findKnown(places.map(({ key }) => key));
  await lookUp(towns, lists, visitor);
  return new Map(
    towns
      .filter(({ checked }) => lists.every(({ name }) => checked.includes(name)))
      .map(({ key, traits }) => [key, wishes.filter((wish) => traits.includes(wish)).length]),
  );
}

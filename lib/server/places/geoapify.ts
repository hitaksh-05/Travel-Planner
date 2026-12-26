import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import type { ActivityCategory } from '@/lib/domain/types';
import { env } from '../env';

/** A place to visit, as it is saved. It never has a price, because Geoapify gives none. */
export interface FoundPlace {
  placeId: string;
  name: string;
  category: ActivityCategory;
  /** Its address, or empty. */
  description: string;
  durationMin: number;
  lat: number;
  lng: number;
  openingHours: string | null;
  wikidataId: string | null;
}

/** An answer that is no use. It never holds the address that was asked, because the key is in it. */
export class PlacesError extends Error {
  /** `status` is that of the answer, if there was one. */
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'PlacesError';
  }
}

const ADDRESS = 'https://api.geoapify.com/v2/places';
const RADIUS_M = 10_000;
/** Geoapify charges a credit for every 20 places, begun or not. */
const PER_CREDIT = 20;

/**
 * Asked for one by one, or a large city would have a hundred restaurants and
 * nothing else. A place that is in two lists counts for the first one.
 */
const KINDS: { type: string; category: ActivityCategory; durationMin: number; limit: number }[] = [
  { type: 'entertainment.museum', category: 'culture', durationMin: 120, limit: 20 },
  { type: 'tourism.sights', category: 'sightseeing', durationMin: 90, limit: 40 },
  { type: 'leisure.park', category: 'other', durationMin: 60, limit: 20 },
  { type: 'catering.restaurant', category: 'food', durationMin: 75, limit: 20 },
];

/** What one `fetchPlaces` costs. */
export const CREDITS_PER_FETCH = KINDS.reduce((sum, { limit }) => sum + Math.ceil(limit / PER_CREDIT), 0);

/** The most that one `fetchPlaces` finds. */
export const PLACES_PER_FETCH = KINDS.reduce((sum, { limit }) => sum + limit, 0);

/** The free plan answers about 5 requests a second, for all cities together. A little is added at random, so that those refused together do not come back together. */
const PAUSES_MS = [1_000, 2_000];

/**
 * Up to 100 places with a name within 10 km, the nearest of each kind. Sends the
 * position and the kinds, nothing else. `missing` has the reasons for lists that
 * could not be had. Throws if that is all of them.
 */
export async function fetchPlaces(
  at: { lat: number; lng: number },
  signal: AbortSignal,
): Promise<{ places: FoundPlace[]; missing: unknown[] }> {
  const answers = await Promise.allSettled(KINDS.map((kind) => fetchPatiently(kind, at, signal)));
  const lists = answers.flatMap((answer) => (answer.status === 'fulfilled' ? [answer.value] : []));
  const missing: unknown[] = answers.flatMap((answer) => (answer.status === 'rejected' ? [answer.reason] : []));
  if (lists.length === 0) throw missing[0];
  const places = new Map<string, FoundPlace>();
  const names = new Set<string>();
  for (const place of lists.flat()) {
    // OpenStreetMap can have a place twice, and a chain many restaurants.
    const name = `${place.category} ${place.name.toLowerCase()}`;
    if (places.has(place.placeId) || names.has(name)) continue;
    places.set(place.placeId, place);
    names.add(name);
  }
  return { places: [...places.values()], missing };
}

/** A list of kinds of places near a position. */
export interface KindList {
  categories: string;
  limit: number;
  radiusM: number;
}

/** The kinds that each place of one list has. Sends the position and the kinds asked for, nothing else. */
export async function fetchKindsNear(
  { categories, limit, radiusM }: KindList,
  { lat, lng }: { lat: number; lng: number },
  signal: AbortSignal,
): Promise<string[][]> {
  const answer = await ask({ categories, filter: `circle:${lng},${lat},${radiusM}`, bias: `proximity:${lng},${lat}`, limit: String(limit) }, signal);
  const read = z.object({ features: z.array(z.object({ properties: z.object({ categories: z.array(z.string()) }) })) }).safeParse(answer);
  if (!read.success) throw new PlacesError('Geoapify answered with something else than places.');
  return read.data.features.map(({ properties }) => properties.categories);
}

/** Tries again after a pause if it was refused for being too fast. */
async function fetchPatiently(...question: Parameters<typeof fetchKind>): Promise<FoundPlace[]> {
  const [, , signal] = question;
  for (const pause of PAUSES_MS) {
    try {
      return await fetchKind(...question);
    } catch (error) {
      if (!(error instanceof PlacesError) || error.status !== 429) throw error;
      // When the time is up, the refusal is what to report.
      await sleep(pause * (1 + Math.random() / 2), undefined, { signal }).catch(() => {
        throw error;
      });
    }
  }
  return fetchKind(...question);
}

async function fetchKind(kind: (typeof KINDS)[number], { lat, lng }: { lat: number; lng: number }, signal: AbortSignal) {
  const query = {
    categories: kind.type,
    // Those without a name are no use here, and would cost credits.
    conditions: 'named',
    filter: `circle:${lng},${lat},${RADIUS_M}`,
    bias: `proximity:${lng},${lat}`,
    limit: String(kind.limit),
  };
  return parsePlaces(await ask(query, signal), kind);
}

async function ask(query: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  const url = new URL(ADDRESS);
  url.search = new URLSearchParams({ ...query, apiKey: env().GEOAPIFY_API_KEY ?? '' }).toString();
  try {
    // To follow a redirect would send the key elsewhere.
    const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal });
    if (!response.ok) throw new PlacesError(`Geoapify answered ${response.status}.`, response.status);
    return await response.json();
  } catch (error) {
    if (error instanceof PlacesError) throw error;
    // The error itself may repeat the address.
    throw new PlacesError(`Geoapify gave no answer (${error instanceof Error ? error.name : 'unknown'}).`);
  }
}

const text = z.string().transform((value) => value.replaceAll('\0', '').toWellFormed().trim());
const maybe = text.optional().catch(undefined);
/** Newer answers have some fields of their own for what older ones only have among the raw tags of OpenStreetMap. */
const feature = z.object({
  properties: z.object({
    place_id: text.pipe(z.string().min(1).max(255)),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    name: maybe,
    name_international: z.object({ en: maybe }).optional().catch(undefined),
    address_line2: maybe,
    opening_hours: maybe,
    wiki_and_media: z.object({ wikidata: maybe }).optional().catch(undefined),
    datasource: z
      .object({ raw: z.object({ 'name:en': maybe, opening_hours: maybe, wikidata: maybe }).optional().catch(undefined) })
      .optional()
      .catch(undefined),
  }),
});

/** Leaves out what cannot be read or has no name. Throws if the whole answer is something else. */
export function parsePlaces(
  answer: unknown,
  { category, durationMin }: Pick<FoundPlace, 'category' | 'durationMin'>,
): FoundPlace[] {
  const { success, data } = z.object({ features: z.array(z.unknown()) }).safeParse(answer);
  if (!success) throw new PlacesError('Geoapify answered with something else than places.');
  return data.features.flatMap((each): FoundPlace[] => {
    const read = feature.safeParse(each);
    if (!read.success) return [];
    const { place_id: placeId, lat, lon: lng, ...rest } = read.data.properties;
    const raw = rest.datasource?.raw;
    const name = rest.name_international?.en || raw?.['name:en'] || rest.name;
    if (!name) return [];
    const wikidataId = rest.wiki_and_media?.wikidata || raw?.wikidata;
    return [
      {
        placeId,
        name: shorten(name, 200),
        category,
        description: shorten(rest.address_line2 ?? '', 300),
        durationMin,
        lat,
        lng,
        openingHours: shorten(rest.opening_hours || raw?.opening_hours || '', 300) || null,
        wikidataId: wikidataId && /^Q[1-9]\d{0,14}$/.test(wikidataId) ? wikidataId : null,
      },
    ];
  });
}

const shorten = (value: string, most: number) => {
  const characters = [...value];
  return characters.length <= most ? value : `${characters.slice(0, most - 1).join('')}…`;
};

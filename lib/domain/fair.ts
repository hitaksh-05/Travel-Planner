/** Places that everyone of a group can afford. Pure; the numbers are in `fairRates.ts`. */
import {
  APART_BY_LAND,
  BUS_FARES,
  COMFORT,
  ROAD_PER_STRAIGHT,
  TYPICAL_BUS_FARE,
  APART_KM,
  CEILING_LOWERED,
  CEILING_STEPS,
  DAILY_PART,
  DOMESTIC_FLIGHT,
  FLIGHT_LEVEL,
  FLIGHT,
  GROUND_LEVEL,
  GROUND_PER_KM,
  LOCAL_TRANSFER,
  MOUNTAIN_GROUND,
  MOUNTAINS,
  REACH_KM_BY_DAYS,
} from './fairRates';
import { distanceKm } from './travel';
import type { CostLevel } from './types';

export const WISHES = ['nature', 'hills', 'beach', 'heritage', 'spiritual', 'food', 'adventure', 'city'] as const;
export type Wish = (typeof WISHES)[number];
export const MAX_WISHES = 3;
/** Fewer answers would show too much about each. */
export const ANSWERS_NEEDED = 3;
export const PLACES_SUGGESTED = 6;
export const MAX_DAYS = 30;
/** New rounds of suggestions for a trip, in any 24 hours. */
export const ROUNDS_A_DAY = 3;

/** Halfway round the Earth. */
const ANYWHERE_KM = 20_038;

export interface Journey {
  /** In a straight line. */
  km: number;
  days: number;
  /** Of the town, per person. */
  dailyInr: number;
  /** Of the country the trip starts in. */
  level: CostLevel;
  abroad: boolean;
  /** Within a country, but not to be had by land at a fair price. */
  byAir?: boolean;
  mountain?: boolean;
  /** The published fare that travel by land follows, where there is one. */
  bus?: BusFare;
}

export interface BusFare {
  /** Per km of road. */
  perKm: number;
  hill: boolean;
  /** Whose fare it is. Null for one that is only typical. */
  state: string | null;
}

export interface Range {
  lowInr: number;
  highInr: number;
}

interface Spot {
  countryCode: string;
  admin: string;
}

/** What the straight line between two places of one country does not show. */
export function terrain(from: Spot, to: Spot): { byAir: boolean; mountain: boolean } {
  const land = ({ countryCode, admin }: Spot) => APART_BY_LAND[countryCode]?.findIndex((joined) => joined.includes(admin)) ?? -1;
  const high = ({ countryCode, admin }: Spot) => MOUNTAINS[countryCode]?.includes(admin) ?? false;
  const domestic = from.countryCode === to.countryCode;
  return { byAir: domestic && land(from) !== land(to), mountain: domestic && (high(from) || high(to)) };
}

/** Only for travel within India: the fare where the trip starts, or in the hills that of where it goes. */
export function busFare(from: Spot, to: Spot): BusFare | undefined {
  if (from.countryCode !== 'IN' || to.countryCode !== 'IN') return undefined;
  const hill = terrain(from, to).mountain;
  // Going down from the hills, the fare of the starting state is the hill one.
  const admin = hill && MOUNTAINS.IN.includes(to.admin) ? to.admin : from.admin;
  const published = Object.hasOwn(BUS_FARES, admin) ? BUS_FARES[admin] : undefined;
  const kind = hill ? 'hill' : 'plain';
  return { perKm: (published ?? TYPICAL_BUS_FARE)[kind], hill, state: published ? admin : null };
}

/** Per person: there and back, and the days there. */
export function estimate({ km, days, dailyInr, level, abroad, byAir, mountain, bus }: Journey): Range {
  const travel = (end: 'low' | 'high') => {
    if (abroad) return FLIGHT.base[end] + 2 * km * FLIGHT.perKm[end];
    const ground = bus ? byBus(end, bus) : byGuess(end);
    if (!byAir) return ground;
    return Math.max(ground, (DOMESTIC_FLIGHT.base[end] + 2 * km * DOMESTIC_FLIGHT.perKm[end]) * FLIGHT_LEVEL[level]);
  };
  // A published fare is the price itself, so only getting to the station depends on the level.
  const byBus = (end: 'low' | 'high', { perKm, hill }: BusFare) =>
    2 * km * perKm * ROAD_PER_STRAIGHT[hill ? 'hill' : 'plain'][end] * COMFORT[end] +
    LOCAL_TRANSFER[end] * GROUND_LEVEL[level];
  const byGuess = (end: 'low' | 'high') => {
    const at = GROUND_PER_KM.findIndex((band) => km <= band.upToKm);
    // Never less than at the end of a nearer band, whose rate may be higher.
    const oneWay = Math.max(km * GROUND_PER_KM[at][end], ...GROUND_PER_KM.slice(0, at).map((band) => band.upToKm * band[end]));
    return (2 * oneWay * (mountain ? MOUNTAIN_GROUND[end] : 1) + LOCAL_TRANSFER[end]) * GROUND_LEVEL[level];
  };
  const total = (end: 'low' | 'high') => travel(end) + days * dailyInr * DAILY_PART[end];
  return { lowInr: Math.floor(total('low') / 100) * 100, highInr: Math.ceil(total('high') / 100) * 100 };
}

/** Beyond this nothing can fit the ceiling, or is worth it for so few days. */
export function reachKm(ceilingInr: number, days: number, level: CostLevel, bus?: BusFare): number {
  const fits = (km: number) => estimate({ km, days, level, dailyInr: 0, abroad: false, bus }).highInr <= ceilingInr;
  let [low, high] = [0, REACH_KM_BY_DAYS[days] ?? ANYWHERE_KM];
  if (fits(high)) return high;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The largest step below the lowest budget: never equal to it. 0 if it is below them all. */
export function ceilingFor(lowestInr: number): number {
  let ceiling = 0;
  for (let power = 1_000; power < lowestInr * 2; power *= 10) {
    for (const step of CEILING_STEPS) {
      const value = Math.round(step * power * CEILING_LOWERED);
      if (value < lowestInr) ceiling = Math.max(ceiling, value);
    }
  }
  return ceiling;
}

/** A town that fits. `ring` is how far out it is, in a few steps. */
export interface Candidate extends Range {
  key: string;
  lat: number;
  lng: number;
  km: number;
  ring: number;
  popularity: number;
  population: number;
}

const better = (a: Candidate, b: Candidate) =>
  b.popularity - a.popularity || b.population - a.population || a.km - b.km || a.key.localeCompare(b.key);

/** From each ring in turn its best known town, skipping those next to one that was taken. */
export function choosePlaces<T extends Candidate>(candidates: T[], most: number): T[] {
  const rings = [...Map.groupBy(candidates, ({ ring }) => ring)]
    .sort(([a], [b]) => a - b)
    .map(([, places]) => places.sort(better));
  const chosen: T[] = [];
  while (chosen.length < most && rings.some((places) => places.length > 0)) {
    for (const places of rings) {
      if (chosen.length === most) break;
      let next = places.shift();
      while (next && chosen.some((each) => distanceKm(each, next!) < APART_KM)) next = places.shift();
      if (next) chosen.push(next);
    }
  }
  return chosen;
}

/**
 * Those that match most wishes, then the cheaper. `matched` has only the towns
 * whose wishes could be checked; without any, the first chosen stay, cheapest first.
 */
export function rankPlaces<T extends Candidate>(
  chosen: T[],
  matched: Map<string, number>,
  most: number,
): (T & { matched: number | null })[] {
  const all = chosen.map((place) => ({ ...place, matched: matched.get(place.key) ?? null }));
  const order = (a: (typeof all)[number], b: (typeof all)[number]) =>
    (b.matched ?? 0) - (a.matched ?? 0) || a.highInr - b.highInr || a.km - b.km;
  if (matched.size > 0) all.sort(order);
  return all.slice(0, most).sort(order);
}

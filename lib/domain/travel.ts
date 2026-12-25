import { addDays, type DateStr } from './dates';

export const TRAVEL_MODES = ['car', 'train', 'flight', 'bus', 'ferry', 'other'] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];

interface Position {
  lat: number;
  lng: number;
}

/** What a clock shows somewhere. `time` is `HH:MM`. */
export interface LocalMoment {
  date: DateStr;
  time: string;
}

/** The way from a stop to the next one. */
export interface LegView {
  fromStopId: string;
  toStopId: string;
  /** In a straight line. */
  km: number;
  /** A suggestion until the traveller chooses one. */
  mode: TravelMode;
  /** A rough estimate. Null for modes that have none. */
  estimatedMinutes: number | null;
  /** Between the times entered. Null while one is missing, or the time zone of a city is not known. */
  minutes: number | null;
  /** In the time of the city it starts from. */
  depart: LocalMoment | null;
  /** In the time of the city it goes to. */
  arrive: LocalMoment | null;
  /** For the whole group. Null means unknown. */
  costMinor: number | null;
}

const EARTH_RADIUS_KM = 6371;

/** Along the surface, as the crow flies. */
export function distanceKm(a: Position, b: Position): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How much longer the way is than a straight line, the speed, and the time around it. */
const ESTIMATES: Partial<Record<TravelMode, { detour: number; kmPerHour: number; extraMinutes: number }>> = {
  car: { detour: 1.3, kmPerHour: 70, extraMinutes: 0 },
  train: { detour: 1.2, kmPerHour: 90, extraMinutes: 30 },
  flight: { detour: 1, kmPerHour: 750, extraMinutes: 180 },
};
const STEP_MINUTES = 15;

/** A rough one, or null for modes that nothing can be said about. */
export function estimateMinutes(km: number, mode: TravelMode): number | null {
  const estimate = ESTIMATES[mode];
  if (!estimate) return null;
  const minutes = ((km * estimate.detour) / estimate.kmPerHour) * 60 + estimate.extraMinutes;
  return Math.max(STEP_MINUTES, Math.round(minutes / STEP_MINUTES) * STEP_MINUTES);
}

const FLIGHT_FROM_KM = 500;

export function suggestMode(km: number): 'train' | 'flight' {
  return km < FLIGHT_FROM_KM ? 'train' : 'flight';
}

/** The time that really passes, or null if a time zone is unknown or the arrival is not after the departure. */
export function realMinutes(
  depart: LocalMoment,
  fromZone: string | null,
  arrive: LocalMoment,
  toZone: string | null,
): number | null {
  if (fromZone === null || toZone === null) return null;
  const [start] = momentsOf(depart, fromZone);
  if (start === undefined) return null;
  const end = momentsOf(arrive, toZone).find((moment) => moment > start);
  return end === undefined ? null : Math.round((end - start) / MINUTE_MS);
}

const MINUTE_MS = 60_000;

/** When a clock there shows this: twice in the hour that is repeated, so two moments. Empty for an unknown zone. */
function momentsOf({ date, time }: LocalMoment, timeZone: string): number[] {
  const shown = Date.parse(`${date}T${time}Z`);
  try {
    const before = offsetAt(Date.parse(`${addDays(date, -1)}T${time}Z`), timeZone);
    const after = offsetAt(Date.parse(`${addDays(date, 1)}T${time}Z`), timeZone);
    const moments = [...new Set([before, after])]
      .map((offset) => ({ offset, moment: shown - offset }))
      .filter(({ offset, moment }) => offsetAt(moment, timeZone) === offset)
      .map(({ moment }) => moment);
    // A time that is skipped counts as if the clocks had not changed yet.
    return moments.length > 0 ? moments.sort((a, b) => a - b) : [shown - before];
  } catch {
    return [];
  }
}

/** How far the clocks of a zone are ahead of UTC, in milliseconds. */
function offsetAt(moment: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(moment);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second')) - moment;
}

/** One leg for each two neighbours, with what is known of it in `known`. */
export function legsBetween(
  stops: { id: string; city: Position }[],
  known: Omit<LegView, 'km' | 'estimatedMinutes'>[],
): LegView[] {
  return stops.slice(1).map((to, i) => {
    const from = stops[i];
    const km = Math.round(distanceKm(from.city, to.city));
    const leg = known.find(({ fromStopId, toStopId }) => fromStopId === from.id && toStopId === to.id);
    const mode = leg?.mode ?? suggestMode(km);
    return {
      fromStopId: from.id,
      toStopId: to.id,
      km,
      mode,
      estimatedMinutes: estimateMinutes(km, mode),
      minutes: leg?.minutes ?? null,
      depart: leg?.depart ?? null,
      arrive: leg?.arrive ?? null,
      costMinor: leg?.costMinor ?? null,
    };
  });
}

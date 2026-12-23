import { addDays, nightsBetween, type DateStr } from './dates';

export interface StopNights {
  id: string;
  nights: number;
}

/** Gives each stop its dates: it arrives when the one before it departs. */
export function layoutStops(start: DateStr, stops: StopNights[]): { id: string; arrival: DateStr; departure: DateStr }[] {
  let arrival = start;
  return stops.map(({ id, nights }) => {
    const span = { id, arrival, departure: addDays(arrival, nights) };
    arrival = span.departure;
    return span;
  });
}

/** Nights still to plan; negative when the stops have more nights than the trip. */
export function unplannedNights(start: DateStr, end: DateStr, stops: StopNights[]): number {
  return stops.reduce((left, stop) => left - stop.nights, nightsBetween(start, end));
}

/**
 * Every date from start to end, with the stops there that day. A stop covers
 * arrival to departure inclusive, so a travel day has both cities.
 */
export function tripDays(
  start: DateStr,
  end: DateStr,
  stops: StopNights[],
): { date: DateStr; stops: { id: string; dayOffset: number }[] }[] {
  const days = Array.from({ length: nightsBetween(start, end) + 1 }, (_, i) => ({
    date: addDays(start, i),
    stops: [] as { id: string; dayOffset: number }[],
  }));
  let arrival = 0;
  for (const { id, nights } of stops) {
    for (let dayOffset = 0; dayOffset <= nights; dayOffset++) {
      days[arrival + dayOffset]?.stops.push({ id, dayOffset });
    }
    arrival += nights;
  }
  return days;
}

/** Cuts the route to fit: nights come off the last stop first, and no stop is removed. */
export function trimToNights(stops: StopNights[], tripNights: number): StopNights[] {
  let left = tripNights;
  return stops.map((stop) => {
    const nights = Math.max(0, Math.min(stop.nights, left));
    left -= nights;
    return { ...stop, nights };
  });
}

/** Timed items in time order (`HH:MM`), then untimed ones in the traveller's order. */
export function sortDay<T extends { startTime: string | null; position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.startTime === b.startTime) return a.position - b.position;
    if (a.startTime === null) return 1;
    if (b.startTime === null) return -1;
    return a.startTime < b.startTime ? -1 : 1;
  });
}

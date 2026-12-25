/*
 * Copies of opened trips, kept on the device so that they can be read without a
 * connection. They belong to one account, which `claim` names. The page shown
 * without a connection (`lib/server/offlinePage.ts`) reads them too.
 *
 * Whatever ends a login calls `forgetSaved`. Saving only works for the account
 * that claimed this page, so an answer that arrives late cannot bring a copy back.
 */

/** A trip as the offline page shows it: ready-made texts, and nothing that is not shown. */
export interface Outline {
  id: string;
  title: string;
  summary: string[];
  sections: { title: string; rows: [text: string, detail?: string][] }[];
}

export type SavedTrip = Outline & { savedAt: number };

interface Saved {
  user: string | null;
  /** The last saved first. */
  trips: SavedTrip[];
}

export const STORE_KEY = 'offlineTrips';
export const MAX_TRIPS = 20;
/** As long as a login lasts without a visit. */
export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function readSaved(): Saved {
  try {
    const { user, trips } = JSON.parse(localStorage.getItem(STORE_KEY)!) as Saved;
    return { user, trips: trips.filter(({ savedAt }) => Date.now() - savedAt <= MAX_AGE_MS) };
  } catch {
    // Nothing saved, or storage is blocked or damaged.
    return { user: null, trips: [] };
  }
}

function write(saved: Saved): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(saved));
  } catch {
    // Full or blocked. Better no copy than an old one.
    erase();
  }
}

/** Who is logged in, as far as this page knows. */
let owner: string | null = null;

export function forgetSaved(): void {
  owner = null;
  erase();
}

function erase(): void {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // Blocked, so nothing was ever stored.
  }
}

/** Says who is logged in. What another account saved goes. */
export function claim(user: string): void {
  owner = user;
  const saved = readSaved();
  if (saved.user !== null && saved.user !== user) erase();
}

export function saveTrip(user: string, outline: Outline): void {
  const saved = readSaved();
  // Another tab may have logged someone else in.
  if (owner !== user || (saved.user !== null && saved.user !== user)) return;
  const others = saved.trips.filter(({ id }) => id !== outline.id);
  write({ user, trips: [{ ...outline, savedAt: Date.now() }, ...others].slice(0, MAX_TRIPS) });
}

function keep(wanted: (trip: SavedTrip) => boolean): void {
  const saved = readSaved();
  const trips = saved.trips.filter(wanted);
  if (trips.length < saved.trips.length) write({ user: saved.user, trips });
}

export const removeSaved = (id: string): void => keep((trip) => trip.id !== id);

/** `ids`: all trips of the person, as the server listed them at `askedAt`. Copies made since then stay. */
export function keepOnly(user: string, ids: string[], askedAt = Date.now()): void {
  if (readSaved().user === user) keep((trip) => ids.includes(trip.id) || trip.savedAt > askedAt);
}

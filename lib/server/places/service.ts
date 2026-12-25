import type { CityPlaces, PlacesStatus } from '@/lib/domain/types';
import { afterReply } from '../background';
import { findActivities } from '../catalogue/queries';
import { requireCity } from '../catalogue/service';
import { env } from '../env';
import { describeError, logger } from '../logger';
import { isAllowed } from '../rateLimit';
import { CREDITS_PER_FETCH, fetchPlaces, PLACES_PER_FETCH, PlacesError } from './geoapify';
import { addCityPhoto, addPlacePhotos } from './photoService';
import { endFetch, findFetch, makeRoom, savePlaces, spendCredits, startFetch } from './queries';

const TIMEOUT_MS = 8_000;
/** Of the 3,000 that the free plan has. */
const MAX_CREDITS_A_DAY = 2_500;
/** For each person, so that one cannot use up everybody's. */
const NEW_CITIES = { max: 20, windowSec: 24 * 60 * 60 };
/** For each network address, so that many accounts do not help. A family or office shares one. */
const NEW_CITIES_PER_NETWORK = { max: 60, windowSec: 24 * 60 * 60 };
/**
 * Of all cities together: about 100 MB of the 500 MB that the free database has.
 * The towns take 70 MB, and the rest is for trips.
 */
const MAX_PLACES = 150_000;
const POLL_MS = 250;

interface Place {
  id: string;
  key: string;
  lat: number;
  lng: number;
}

/** Who opens a city, and from where. */
export interface Visitor {
  id: string;
  emailConfirmed: boolean;
  network: string;
}

/** What there is to do in a city, for someone who is logged in. The first time, this looks for places. */
export async function openCity(cityKey: string, visitor: Visitor): Promise<CityPlaces> {
  const { id } = await requireCity(cityKey);
  // Anyone can make accounts, so only those with a confirmed address make us ask others.
  const [status] = await Promise.all([placesFor(cityKey, visitor), visitor.emailConfirmed && addCityPhoto(id, visitor.id)]);
  // There can be many, so the reply does not wait for them.
  if (visitor.emailConfirmed) afterReply(() => addPlacePhotos(id, visitor.id));
  const { city } = await requireCity(cityKey);
  return { status, city, activities: await findActivities(id, {}) };
}

/**
 * Makes sure that the places of a city are saved, and fetches them if they are
 * not. An old list is good enough for now, so a new one is fetched after the reply.
 */
export async function placesFor(cityKey: string, visitor: Visitor): Promise<PlacesStatus> {
  const { id, city } = await requireCity(cityKey);
  const { fresh, everFetched } = await findFetch(id);
  if (fresh) return 'ready';
  if (!env().GEOAPIFY_API_KEY) return 'unavailable';
  const place = { id, key: city.key, lat: city.lat, lng: city.lng };
  if (!visitor.emailConfirmed) return everFetched ? 'stale' : 'unconfirmed';
  if (!everFetched) return refresh(place, visitor);
  afterReply(async () => {
    await refresh(place, visitor).catch((error) => logger.error('places_refresh_failed', { error: describeError(error) }));
  });
  return 'stale';
}

/** Fetches, or waits for whoever is doing so already. */
async function refresh(place: Place, visitor: Visitor): Promise<PlacesStatus> {
  const giveUp = Date.now() + TIMEOUT_MS + 1_000;
  while (!(await startFetch(place.id))) {
    const { fresh, waiting, everFetched } = await findFetch(place.id);
    // One that is waiting and has places lacks only some of them.
    if (fresh || (waiting && everFetched)) return 'ready';
    if (waiting || Date.now() > giveUp) return 'unavailable';
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  try {
    if (!(await isWithinLimits(visitor))) {
      await endFetch(place.id, false);
      return 'limit';
    }
    if (!(await makeRoom(place.id, { needed: PLACES_PER_FETCH, most: MAX_PLACES }))) {
      logger.error('places_full', { most: MAX_PLACES });
      await endFetch(place.id, true);
      return 'unavailable';
    }
    if (!(await spendCredits(CREDITS_PER_FETCH, MAX_CREDITS_A_DAY))) {
      await endFetch(place.id, false);
      return 'limit';
    }
    const { places, missing } = await fetchPlaces(place, AbortSignal.timeout(TIMEOUT_MS));
    if (missing.length > 0) logger.warn('places_incomplete', { error: describeError(missing[0]) });
    await savePlaces(place, places, missing.length === 0);
    return 'ready';
  } catch (error) {
    await endFetch(place.id, true);
    // Only a refused key needs the owner to do something.
    const refused = error instanceof PlacesError && (error.status === 401 || error.status === 403);
    const isOurs = !(error instanceof PlacesError);
    logger[refused || isOurs ? 'error' : 'warn']('places_failed', { error: describeError(error) });
    return 'unavailable';
  }
}

const isWithinLimits = async ({ id, network }: Visitor): Promise<boolean> =>
  (await isAllowed('new-cities', id, NEW_CITIES)) && isAllowed('new-cities-network', network, NEW_CITIES_PER_NETWORK);

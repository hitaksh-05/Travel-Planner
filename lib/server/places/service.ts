import type { CityPlaces, PlacesStatus } from '@/lib/domain/types';
import { afterReply } from '../background';
import { findActivities } from '../catalogue/queries';
import { requireCity } from '../catalogue/service';
import { env } from '../env';
import { AppError } from '../errors';
import { describeError, logger } from '../logger';
import { rateLimit } from '../rateLimit';
import { CREDITS_PER_FETCH, fetchPlaces, PlacesError } from './geoapify';
import { addCityPhoto, addPlacePhotos } from './photoService';
import { endFetch, findFetch, savePlaces, spendCredits, startFetch } from './queries';

const TIMEOUT_MS = 8_000;
/** Of the 3,000 that the free plan has. */
const MAX_CREDITS_A_DAY = 2_500;
/** For each person, so that one cannot use up everybody's. */
const NEW_CITIES = { max: 20, windowSec: 24 * 60 * 60 };
const POLL_MS = 250;

interface Place {
  id: string;
  key: string;
  lat: number;
  lng: number;
}

/** What there is to do in a city, for someone who is logged in. The first time, this looks for places. */
export async function openCity(cityKey: string, userId: string): Promise<CityPlaces> {
  const { id } = await requireCity(cityKey);
  const [status] = await Promise.all([placesFor(cityKey, userId), addCityPhoto(id)]);
  // There can be many, so the reply does not wait for them.
  afterReply(() => addPlacePhotos(id));
  const { city } = await requireCity(cityKey);
  return { status, city, activities: await findActivities(id, {}) };
}

/**
 * Makes sure that the places of a city are saved, and fetches them if they are
 * not. An old list is good enough for now, so a new one is fetched after the reply.
 */
export async function placesFor(cityKey: string, userId: string): Promise<PlacesStatus> {
  const { id, city } = await requireCity(cityKey);
  const { fresh, everFetched } = await findFetch(id);
  if (fresh) return 'ready';
  if (!env().GEOAPIFY_API_KEY) return 'unavailable';
  const place = { id, key: city.key, lat: city.lat, lng: city.lng };
  if (!everFetched) return refresh(place, userId);
  afterReply(async () => {
    await refresh(place, userId).catch((error) => logger.error('places_refresh_failed', { error: describeError(error) }));
  });
  return 'stale';
}

/** Fetches, or waits for whoever is doing so already. */
async function refresh(place: Place, userId: string): Promise<PlacesStatus> {
  const giveUp = Date.now() + TIMEOUT_MS + 1_000;
  while (!(await startFetch(place.id))) {
    const { fresh, waiting } = await findFetch(place.id);
    if (fresh) return 'ready';
    if (waiting || Date.now() > giveUp) return 'unavailable';
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  try {
    if (!(await mayFetch(userId))) {
      await endFetch(place.id, false);
      return 'limit';
    }
    await savePlaces(place, await fetchPlaces(place, AbortSignal.timeout(TIMEOUT_MS)));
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

async function mayFetch(userId: string): Promise<boolean> {
  try {
    await rateLimit('new-cities', userId, NEW_CITIES);
  } catch (error) {
    if (error instanceof AppError && error.code === 'RATE_LIMITED') return false;
    throw error;
  }
  return spendCredits(CREDITS_PER_FETCH, MAX_CREDITS_A_DAY);
}

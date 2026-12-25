import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { activities, cities } from '../db/schema';
import { describeError, logger } from '../logger';
import { isAllowed } from '../rateLimit';
import { findPhoto, findPhotos, type Photo } from './photos';

/** Someone is waiting for the page. */
const CITY_TIMEOUT_MS = 3_000;
const PLACES_TIMEOUT_MS = 25_000;

/** Lookups a day, each for one city or for the places in one: for each person, and for everybody together. */
const PER_PERSON = { max: 50, windowSec: 24 * 60 * 60 };
const FOR_ALL = { max: 1_500, windowSec: 24 * 60 * 60 };

/** Before anything is marked as tried, so that what is left out today is still due for others. */
const mayLook = async (userId: string): Promise<boolean> =>
  (await isAllowed('photos', userId, PER_PERSON)) && isAllowed('photos-all', 'all', FOR_ALL);

/** No picture, and none was looked for in the last 90 days. */
const isDue = ({ imageUrl, imageCheckedAt }: typeof cities | typeof activities) =>
  and(isNull(imageUrl), or(isNull(imageCheckedAt), sql`${imageCheckedAt} < now() - interval '90 days'`));
/** Written before looking, so that nobody else does, and it stays if that fails: then it is due again after a day. */
const TRIED = { imageCheckedAt: sql`now() - interval '89 days'` };

const result = (photo: Photo | null) => ({
  imageCheckedAt: sql`now()`,
  ...(photo && { imageUrl: photo.url, imageCredit: photo.credit, imageLicence: photo.licence }),
});

/** Looks for a picture of a city that has none, for 3 seconds at most. Never throws. An admin's city is left alone. */
export async function addCityPhoto(cityId: string, userId: string): Promise<void> {
  await quietly(async () => {
    const due = and(eq(cities.id, cityId), isNull(cities.adminEditedAt), isDue(cities));
    if ((await getDb().$count(cities, due)) === 0 || !(await mayLook(userId))) return;
    const [city] = await getDb()
      .update(cities)
      .set(TRIED)
      .where(due)
      .returning({ name: cities.name, lat: cities.lat, lng: cities.lng });
    if (!city) return;
    const photo = await findPhoto(city, AbortSignal.timeout(CITY_TIMEOUT_MS));
    await getDb().update(cities).set(result(photo)).where(and(eq(cities.id, cityId), isNull(cities.imageUrl)));
  });
}

/** The same for the places in a city, after the reply. Only for those that OpenStreetMap links to Wikidata. */
export async function addPlacePhotos(cityId: string, userId: string): Promise<void> {
  await quietly(async () => {
    const due = and(
      eq(activities.cityId, cityId),
      eq(activities.source, 'geoapify'),
      isNotNull(activities.wikidataId),
      isNotNull(activities.lat),
      isDue(activities),
    );
    if ((await getDb().$count(activities, due)) === 0 || !(await mayLook(userId))) return;
    const places = await getDb()
      .update(activities)
      .set(TRIED)
      .where(due)
      .returning({
        id: activities.id,
        name: activities.name,
        lat: activities.lat,
        lng: activities.lng,
        wikidataId: activities.wikidataId,
      });
    if (places.length === 0) return;
    const subjects = places.map(({ name, lat, lng, wikidataId }) => ({ name, lat: lat!, lng: lng!, wikidataId: wikidataId! }));
    const photos = await findPhotos(subjects, AbortSignal.timeout(PLACES_TIMEOUT_MS));
    for (const [i, { id }] of places.entries()) {
      await getDb().update(activities).set(result(photos[i])).where(eq(activities.id, id));
    }
  });
}

/** A missing picture is no reason to fail. */
async function quietly(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    logger.warn('photos_failed', { error: describeError(error) });
  }
}

import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { activities, cities } from '../db/schema';
import { describeError, logger } from '../logger';
import { findPhoto, findPhotos, type Photo } from './photos';

/** Someone is waiting for the page. */
const CITY_TIMEOUT_MS = 3_000;
const PLACES_TIMEOUT_MS = 25_000;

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
export async function addCityPhoto(cityId: string): Promise<void> {
  await quietly(async () => {
    const [city] = await getDb()
      .update(cities)
      .set(TRIED)
      .where(and(eq(cities.id, cityId), isNull(cities.adminEditedAt), isDue(cities)))
      .returning({ name: cities.name, lat: cities.lat, lng: cities.lng });
    if (!city) return;
    const photo = await findPhoto(city, AbortSignal.timeout(CITY_TIMEOUT_MS));
    await getDb().update(cities).set(result(photo)).where(and(eq(cities.id, cityId), isNull(cities.imageUrl)));
  });
}

/** The same for the places in a city, after the reply. Only for those that OpenStreetMap links to Wikidata. */
export async function addPlacePhotos(cityId: string): Promise<void> {
  await quietly(async () => {
    const places = await getDb()
      .update(activities)
      .set(TRIED)
      .where(
        and(
          eq(activities.cityId, cityId),
          eq(activities.source, 'geoapify'),
          isNotNull(activities.wikidataId),
          isNotNull(activities.lat),
          isDue(activities),
        ),
      )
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

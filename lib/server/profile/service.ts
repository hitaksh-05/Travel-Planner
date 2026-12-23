import { z } from 'zod';
import type { Me } from '@/lib/domain/types';
import { AppError } from '../errors';
import { currencyCode, imageLink, personName } from '../inputs';
import { findCityId, findItineraryId, findMe, setCitySaved, setItinerarySaved, updateUser } from './queries';

export const profileChanges = z.strictObject({
  name: personName.optional(),
  photoUrl: imageLink.optional(),
  currency: currencyCode.optional(),
});

export async function getMe(userId: string): Promise<Me> {
  const me = await findMe(userId);
  // Deleted between the session check and here.
  if (!me) throw new AppError('LOGIN_REQUIRED');
  return me;
}

/** Changes only the fields that were sent. */
export async function updateProfile(userId: string, changes: z.infer<typeof profileChanges>): Promise<Me> {
  const { photoUrl, ...rest } = changes;
  if (Object.keys(changes).length > 0) await updateUser(userId, { ...rest, image: photoUrl });
  return getMe(userId);
}

/** Saving twice, or removing what is not saved, is fine. */
export async function saveCity(userId: string, key: string, saved: boolean): Promise<Me> {
  const cityId = await findCityId(key);
  if (!cityId) throw new AppError('NOT_FOUND');
  await setCitySaved(userId, cityId, saved);
  return getMe(userId);
}

export async function saveItinerary(userId: string, key: string, saved: boolean): Promise<Me> {
  const itineraryId = await findItineraryId(key);
  if (!itineraryId) throw new AppError('NOT_FOUND');
  await setItinerarySaved(userId, itineraryId, saved);
  return getMe(userId);
}

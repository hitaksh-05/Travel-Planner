import { z } from 'zod';
import { ACTIVITY_CATEGORIES, COST_LEVELS, type Activity, type City } from '@/lib/domain/types';
import { AppError } from '../errors';
import { findActivities, findCities, findCity } from './queries';

const searchText = z.string().trim().max(100).optional();

export const citySearch = z.strictObject({
  q: searchText,
  region: z.string().max(100).optional(),
  costLevel: z.enum(COST_LEVELS).optional(),
});

export const activitySearch = z.strictObject({
  q: searchText,
  category: z.enum(ACTIVITY_CATEGORIES).optional(),
  maxInr: z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number)
    .optional(),
});

/** Most popular first. */
export function listCities(search: z.infer<typeof citySearch>): Promise<City[]> {
  return findCities(search);
}

export async function getCity(key: string): Promise<City> {
  return (await requireCity(key)).city;
}

export async function listActivities(cityKey: string, search: z.infer<typeof activitySearch>): Promise<Activity[]> {
  const { id } = await requireCity(cityKey);
  return findActivities(id, search);
}

async function requireCity(key: string): Promise<{ id: string; city: City }> {
  const found = await findCity(key);
  if (!found) throw new AppError('NOT_FOUND');
  return found;
}

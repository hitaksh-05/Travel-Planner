import { z } from 'zod';
import { BUDGET_CATEGORIES, COST_LEVELS } from '@/lib/domain/types';
import { imageLink, longText, shortText } from '../inputs';
import { MAX_NIGHTS, MAX_TITLE } from '../trips/schemas';

/** Whole rupees. */
const rupees = z.int().min(0).max(1_000_000_000);
/** Part of a web address, so it never changes. */
const key = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const words = z.array(shortText(100)).max(20);
const title = shortText(MAX_TITLE);
const description = longText(5_000);

export const pageQuery = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,5}$/)
    .transform(Number)
    .optional(),
});

export const cityListQuery = pageQuery.extend({ q: z.string().trim().max(100).optional() });

export const roleChange = z.strictObject({ role: z.enum(['user', 'admin']) });
export type Role = z.infer<typeof roleChange>['role'];

const cityDetails = z.strictObject({
  name: shortText(100),
  aliases: words,
  countryName: shortText(100),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  admin: z.string().trim().max(100).optional(),
  region: shortText(100),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  imageUrl: imageLink,
  description,
  costLevel: z.enum(COST_LEVELS),
  dailyCostInr: rupees,
  popularity: z.int().min(0).max(100),
});
export const newCity = z.strictObject({ key, ...cityDetails.shape });
export type NewCity = z.infer<typeof newCity>;
export const cityChanges = cityDetails.partial();
export type CityChanges = z.infer<typeof cityChanges>;

/** How many stops and activities the days may make is checked by the service, as for trips. */
const days = z
  .array(
    z.strictObject({
      cityKey: z.string().min(1).max(100),
      title,
      description,
      activities: z.array(title),
      costInr: rupees,
      foodInr: rupees,
      transportInr: rupees,
      note: description,
    }),
  )
  .min(1)
  .max(MAX_NIGHTS + 1);

const itineraryDetails = z.strictObject({
  title,
  description,
  country: shortText(100),
  region: shortText(100),
  coverUrl: imageLink,
  travelStyles: words,
  bestTime: shortText(100),
  budgetCategory: z.enum(BUDGET_CATEGORIES),
  guidePriceInr: rupees,
  costBreakdown: z.strictObject({
    accommodation: rupees,
    food: rupees,
    localTransport: rupees,
    intercityTransport: rupees,
    activities: rupees,
    miscellaneous: rupees,
  }),
  featured: z.boolean(),
  published: z.boolean(),
  days,
});
export const newItinerary = z.strictObject({ key, ...itineraryDetails.shape });
export type NewItinerary = z.infer<typeof newItinerary>;
/** Days are replaced as a whole. */
export const itineraryChanges = itineraryDetails.partial();
export type ItineraryChanges = z.infer<typeof itineraryChanges>;

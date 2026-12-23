import { z } from 'zod';
import { calendarDate } from '../inputs';

const filter = z.string().max(100).optional();

export const itinerarySearch = z.strictObject({
  q: z.string().trim().max(100).optional(),
  region: filter,
  style: filter,
  maxDays: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .optional(),
});
export type ItinerarySearch = z.infer<typeof itinerarySearch>;

export const itineraryUse = z.strictObject({ startDate: calendarDate, clientToken: z.guid() });
export type ItineraryUse = z.infer<typeof itineraryUse>;

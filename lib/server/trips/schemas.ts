import { z } from 'zod';
import { nightsBetween, type DateStr } from '@/lib/domain/dates';
import { amount, calendarDate, currencyCode, imageLink, longText, shortText } from '../inputs';

export const MAX_NIGHTS = 365;
export const MAX_STOPS = 50;

/** Why a trip cannot have these dates. */
export function windowProblem(start: DateStr, end: DateStr): 'before_start' | 'too_long' | undefined {
  const nights = nightsBetween(start, end);
  if (nights < 0) return 'before_start';
  return nights > MAX_NIGHTS ? 'too_long' : undefined;
}

function checkWindow({ startDate, endDate }: { startDate?: DateStr; endDate?: DateStr }, ctx: z.RefinementCtx): void {
  const code = startDate && endDate && windowProblem(startDate, endDate);
  if (code) ctx.addIssue({ code: 'custom', path: ['endDate'], params: { code } });
}

const nights = z.int().min(0).max(MAX_NIGHTS);
const cityKey = z.string().min(1).max(100);

/** In every change to a trip: the version it is based on. */
const version = z.int();
/** In a change that may ask first: whether its side effects were agreed to. */
const confirm = z.boolean().optional();

const title = shortText(120);
const optionalDetails = {
  note: longText(5_000).optional(),
  coverUrl: imageLink.optional(),
  travellers: z.int().min(1).max(50).optional(),
  targetMinor: amount.nullable().optional(),
};

/** How many stops there may be is checked by the service, which has its own error for it. */
export const newTrip = z
  .strictObject({
    title,
    startDate: calendarDate,
    endDate: calendarDate,
    ...optionalDetails,
    currency: currencyCode.optional(),
    stops: z.array(z.strictObject({ cityKey, nights })).optional(),
    clientToken: z.guid(),
  })
  .superRefine(checkWindow);
export type NewTrip = z.infer<typeof newTrip>;

export const tripChanges = z
  .strictObject({
    version,
    confirm,
    title: title.optional(),
    startDate: calendarDate.optional(),
    endDate: calendarDate.optional(),
    ...optionalDetails,
  })
  .superRefine(checkWindow);
export type TripChanges = z.infer<typeof tripChanges>;

export const tripRemoval = z.strictObject({ version });

export const tripSearch = z.strictObject({ q: z.string().trim().max(100).optional() });

export const newStop = z.strictObject({ version, confirm, cityKey, nights });
export type NewStop = z.infer<typeof newStop>;

export const stopChanges = z.strictObject({ version, confirm, nights });
export type StopChanges = z.infer<typeof stopChanges>;

export const stopRemoval = z.strictObject({ version, confirm });
export type StopRemoval = z.infer<typeof stopRemoval>;

export const stopOrder = z.strictObject({ version, stopIds: z.array(z.string()) });
export type StopOrder = z.infer<typeof stopOrder>;

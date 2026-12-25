import { z } from 'zod';
import { nightsBetween, type DateStr } from '@/lib/domain/dates';
import { TRAVEL_MODES } from '@/lib/domain/travel';
import { ACTIVITY_CATEGORIES } from '@/lib/domain/types';
import { COST_BASES, EXPENSE_CATEGORIES } from '../db/schema';
import { amount, calendarDate, currencyCode, imageLink, longText, shortText, timeOfDay } from '../inputs';

export const MAX_NIGHTS = 365;
export const MAX_STOPS = 50;
/** Per stop. */
export const MAX_ACTIVITIES = 200;
export const MAX_EXPENSES = 200;
const MAX_DURATION_MIN = 7 * 24 * 60;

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

export const MAX_TITLE = 120;
const title = shortText(MAX_TITLE);
const note = longText(5_000);
const optionalDetails = {
  note: note.optional(),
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

/** For copying a ready-made or shared trip. */
export const tripCopy = z.strictObject({ startDate: calendarDate, clientToken: z.guid() });
export type TripCopy = z.infer<typeof tripCopy>;

/** For deleting something that needs no confirmation from the server. */
export const removal = z.strictObject({ version });

export const visibilityChange = z.strictObject({ version });

export const tripSearch = z.strictObject({ q: z.string().trim().max(100).optional() });

export const newStop = z.strictObject({ version, confirm, cityKey, nights });
export type NewStop = z.infer<typeof newStop>;

export const stopChanges = z.strictObject({ version, confirm, nights });
export type StopChanges = z.infer<typeof stopChanges>;

export const stopRemoval = z.strictObject({ version, confirm });
export type StopRemoval = z.infer<typeof stopRemoval>;

export const stopOrder = z.strictObject({ version, confirm, stopIds: z.array(z.string()) });
export type StopOrder = z.infer<typeof stopOrder>;

/** On the clocks of the place itself. */
const localMoment = z.strictObject({ date: calendarDate, time: timeOfDay }).nullable().optional();

/** What is left out stays as it is. Null takes a time or the cost away. */
export const legChanges = z.strictObject({
  version,
  confirm,
  fromStopId: z.string(),
  toStopId: z.string(),
  mode: z.enum(TRAVEL_MODES).optional(),
  depart: localMoment,
  arrive: localMoment,
  costMinor: amount.nullable().optional(),
});
export type LegChanges = z.infer<typeof legChanges>;

/** Null means not scheduled. Whether the stop has that day is checked by the service. */
const dayOffset = z.int().min(0).max(MAX_NIGHTS).nullable();
const activityDetails = {
  startTime: timeOfDay.nullable().optional(),
  durationMin: z.int().min(1).max(MAX_DURATION_MIN).nullable().optional(),
  note: note.optional(),
  category: z.enum(ACTIVITY_CATEGORIES).optional(),
  /** Null or left out means unknown, and 0 means free. */
  costMinor: amount.nullable().optional(),
  costBasis: z.enum(COST_BASES).optional(),
};

/** Either from the catalogue, which gives it a name, type and cost, or the traveller's own. */
export const newActivity = z
  .strictObject({
    version,
    activityKey: z.string().min(1).max(100).optional(),
    name: title.optional(),
    dayOffset,
    ...activityDetails,
  })
  .superRefine((input, ctx) => {
    const refuse = (path: string, code: string) => ctx.addIssue({ code: 'custom', path: [path], params: { code } });
    if (input.activityKey === undefined) {
      if (input.name === undefined) refuse('name', 'missing');
      return;
    }
    for (const field of ['name', 'category', 'costMinor', 'costBasis'] as const) {
      if (input[field] !== undefined) refuse(field, 'custom_only');
    }
  });
export type NewActivity = z.infer<typeof newActivity>;

export const activityChanges = z.strictObject({
  version,
  name: title.optional(),
  dayOffset: dayOffset.optional(),
  ...activityDetails,
});
export type ActivityChanges = z.infer<typeof activityChanges>;

export const activityOrder = z.strictObject({ version, dayOffset, activityIds: z.array(z.string()) });
export type ActivityOrder = z.infer<typeof activityOrder>;

const expenseFields = {
  title,
  category: z.enum(EXPENSE_CATEGORIES),
  amountMinor: amount,
  date: calendarDate.nullable().optional(),
};
/** True switches off the estimate of the expense's category. */
const replaceEstimate = z.boolean().optional();

export const newExpense = z.strictObject({ version, ...expenseFields, replaceEstimate });
export type NewExpense = z.infer<typeof newExpense>;

export const expenseChanges = z.strictObject({
  version,
  ...z.strictObject(expenseFields).partial().shape,
  replaceEstimate,
});
export type ExpenseChanges = z.infer<typeof expenseChanges>;

export const estimateChanges = z.strictObject({
  version,
  accommodation: z.boolean().optional(),
  food: z.boolean().optional(),
});
export type EstimateChanges = z.infer<typeof estimateChanges>;

export const currencyChange = z.strictObject({ version, currency: currencyCode });
export type CurrencyChange = z.infer<typeof currencyChange>;

export const dismissal = z.strictObject({ version, key: z.string().min(1).max(200), dismissed: z.boolean() });
export type Dismissal = z.infer<typeof dismissal>;

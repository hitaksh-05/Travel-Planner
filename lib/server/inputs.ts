import { z } from 'zod';
import { isCommonPassword } from '@/lib/data/commonPasswords';
import { isDateStr } from '@/lib/domain/dates';
import { CURRENCIES } from '@/lib/domain/money';
import { safeReturnTo } from '@/lib/domain/returnTo';

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;

/** For `superRefine`. Counts Unicode code points: a simple emoji is one, a joined one such as a family several. */
const atMost = (max: number) => (text: string, ctx: z.RefinementCtx) => {
  if ([...text].length > max) ctx.addIssue({ code: 'custom', params: { code: 'too_big' } });
};

const LINE_BREAK = /[\n\v\f\r\u0085\u2028\u2029]/;
/** Anything but spaces, control characters, joiners, direction marks and blank letters. */
const VISIBLE = /[^\p{White_Space}\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/u;

export const hasVisible = (text: string): boolean => VISIBLE.test(text);

/** For `superRefine`. */
const oneVisibleLine = (text: string, ctx: z.RefinementCtx) => {
  const refuse = (code: string) => ctx.addIssue({ code: 'custom', params: { code } });
  if (LINE_BREAK.test(text)) refuse('line_break');
  // An empty text is already refused as too small.
  else if (text !== '' && !hasVisible(text)) refuse('invisible');
};

/** A name or title, on one line and with something to see. */
export const shortText = (max: number) => z.string().trim().min(1).superRefine(oneVisibleLine).superRefine(atMost(max));

/** Free text, kept exactly as typed. May be empty. */
export const longText = (max: number) => z.string().superRefine(atMost(max));

/** Whether a trip can have this date. The years leave room for date arithmetic and catch slips such as 20270. */
export const isTripDate = (date: string): boolean => isDateStr(date) && date >= '1900' && date < '2200';

export const calendarDate = z.string().refine(isTripDate);

export const MAX_AMOUNT = 1_000_000_000_000;

/** Whole minor units. */
export const amount = z.int().min(0).max(MAX_AMOUNT);

/** `HH:MM`, as the database keeps it. */
export const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Whether an id from an address can be looked up; PostgreSQL fails on anything else. */
export const isId = (text: string): boolean => z.guid().safeParse(text).success;

/** A password being chosen. Counts Unicode code points. */
export const newPassword = z.string().superRefine((password, ctx) => {
  const refuse = (code: string) => ctx.addIssue({ code: 'custom', params: { code } });
  const { length } = [...password];
  if (length < MIN_PASSWORD) refuse('too_small');
  else if (length > MAX_PASSWORD) refuse('too_big');
  else if (isCommonPassword(password)) refuse('too_common');
});

/** A password being checked. Rules for new passwords do not apply to it. */
export const typedPassword = z.string().min(1).max(MAX_PASSWORD * 2);

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const personName = shortText(100);

export const currencyCode = z.string().refine((code) => CURRENCIES.includes(code));

/** An image link, or nothing. */
export const imageLink = z
  .union([z.literal(''), z.null(), z.url({ protocol: /^https$/, hostname: z.regexes.hostname }).max(2_000)])
  .transform((link) => link || null);

/** The page to go to after an emailed link. Becomes null when absent. */
export const returnTo = z
  .string()
  .refine((path) => safeReturnTo(path) !== null)
  .optional()
  .transform((path) => safeReturnTo(path));

/** The secret part of an emailed link. */
export const linkToken = z.string().min(1).max(200);

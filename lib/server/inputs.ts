import { z } from 'zod';
import { isCommonPassword } from '@/lib/data/commonPasswords';
import { CURRENCIES } from '@/lib/domain/money';
import { safeReturnTo } from '@/lib/domain/returnTo';

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;

/** A password being chosen. Counts characters as people see them, so an emoji is one. */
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

export const personName = z.string().trim().min(1).max(100);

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

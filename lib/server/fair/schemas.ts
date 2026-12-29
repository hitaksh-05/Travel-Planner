import { z } from 'zod';
import { MAX_DAYS, MAX_WISHES, WISHES } from '@/lib/domain/fair';
import { MAX_AMOUNT } from '@/lib/domain/money';
import { currencyCode } from '../inputs';

export const basics = z.strictObject({
  startKey: z.string().min(1).max(200),
  days: z.int().min(1).max(MAX_DAYS),
});
export type Basics = z.infer<typeof basics>;

export const answer = z.strictObject({
  budgetMinor: z.int().min(1).max(MAX_AMOUNT),
  currency: currencyCode,
  wishes: z
    .array(z.enum(WISHES))
    .max(MAX_WISHES)
    .refine((wishes) => new Set(wishes).size === wishes.length),
  /** The other members who were listed when it was saved. */
  members: z.array(z.uuid()).max(100),
});
export type Answer = z.infer<typeof answer>;

import { z } from 'zod';
import { MAX_AMOUNT } from '@/lib/domain/money';
import { currencyCode, shortText } from '../inputs';

export const MAX_SHARED_COSTS = 500;
export const MAX_PAYMENTS = 500;
/** More people than a trip has members, because those who left stay in old costs. */
const MAX_PEOPLE = 100;

const person = z.guid();
const paid = z.int().min(1).max(MAX_AMOUNT);
const share = z.int().min(0).max(MAX_AMOUNT);
/** A currency's balance can be many times the largest single amount. */
const balance = z.int();

const split = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('equal'), personIds: z.array(person).min(1).max(MAX_PEOPLE) }),
  z.strictObject({
    kind: z.literal('exact'),
    shares: z.array(z.strictObject({ personId: person, shareMinor: share })).min(1).max(MAX_PEOPLE),
  }),
]);

const costFields = { title: shortText(120), amountMinor: paid, currency: currencyCode, paidBy: person, split };

/** Each person once, and typed amounts add up to the whole, to the last unit. */
function checkSplit(input: { amountMinor: number; split: z.infer<typeof split> }, ctx: z.RefinementCtx): void {
  const refuse = (code: string) => ctx.addIssue({ code: 'custom', path: ['split'], params: { code } });
  const { split: how } = input;
  const ids = how.kind === 'equal' ? how.personIds : how.shares.map(({ personId }) => personId);
  if (new Set(ids).size !== ids.length) refuse('duplicate');
  if (how.kind === 'exact' && how.shares.reduce((sum, each) => sum + each.shareMinor, 0) !== input.amountMinor) {
    refuse('shares_total');
  }
}

export const newCost = z.strictObject({ clientToken: z.guid(), ...costFields }).superRefine(checkSplit);
export type NewCost = z.infer<typeof newCost>;

/** All of it anew, because the amount, currency and shares only mean something together. */
export const costChange = z.strictObject({ version: z.int(), ...costFields }).superRefine(checkSplit);
export type CostChange = z.infer<typeof costChange>;

export const costRemoval = z.strictObject({ version: z.int() });

/** `fromMinor` and `toMinor` are the two balances as they were seen, so that a payment is not recorded twice. */
export const newPayment = z.strictObject({
  clientToken: z.guid(),
  fromId: person,
  toId: person,
  amountMinor: z.int().min(1),
  currency: currencyCode,
  fromMinor: balance,
  toMinor: balance,
});
export type NewPayment = z.infer<typeof newPayment>;

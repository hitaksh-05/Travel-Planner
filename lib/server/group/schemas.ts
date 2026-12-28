import { z } from 'zod';
import { VOTES } from '@/lib/domain/types';
import { GUEST_ROLES } from '../db/schema';
import { amount, currencyCode, email, linkToken, longText, shortText } from '../inputs';
import { MAX_NIGHTS, MAX_TITLE } from '../trips/schemas';

/** With the owner. */
export const MAX_MEMBERS = 20;
/** Links of one trip that work at the same time. */
export const MAX_INVITES = 20;
/** Per trip. */
export const MAX_IDEAS = 100;
/** Per member and trip. */
export const MAX_PRIVATE_EXPENSES = 200;

const role = z.enum(GUEST_ROLES);

/** With an address, the link is emailed there instead of being returned. */
export const newInvite = z.strictObject({ role, email: email.optional() });
export type NewInvite = z.infer<typeof newInvite>;

export const inviteToken = z.strictObject({ token: linkToken });
export const roleChange = z.strictObject({ role });
export const friendToAdd = z.strictObject({ userId: z.guid(), role });
/** Friends that one person may add to trips in a day. */
export const FRIEND_ADDS_A_DAY = 100;

const key = z.string().min(1).max(100);

/** A town, a listed activity in it, or an activity of the member's own. */
export const newIdea = z
  .strictObject({ cityKey: key, activityKey: key.optional(), name: shortText(MAX_TITLE).optional(), note: longText(500).optional() })
  .superRefine((input, ctx) => {
    if (input.activityKey !== undefined && input.name !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['name'], params: { code: 'custom_only' } });
    }
  });
export type NewIdea = z.infer<typeof newIdea>;

/** Null takes the vote back. */
export const vote = z.strictObject({ vote: z.enum(VOTES).nullable() });

/** `nights` is for a town. For an activity it is `stopId`, and the activity starts without a day. */
export const ideaUse = z.strictObject({
  version: z.int(),
  confirm: z.boolean().optional(),
  nights: z.int().min(0).max(MAX_NIGHTS).optional(),
  stopId: z.string().optional(),
});
export type IdeaUse = z.infer<typeof ideaUse>;

/** Every amount comes with the currency it was typed in, so that it can never be taken for another one. */
export const privateTarget = z.strictObject({ currency: currencyCode, targetMinor: amount.nullable() });
export type PrivateTarget = z.infer<typeof privateTarget>;

export const newPrivateExpense = z.strictObject({ currency: currencyCode, title: shortText(MAX_TITLE), amountMinor: amount });
export type NewPrivateExpense = z.infer<typeof newPrivateExpense>;

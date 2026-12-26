import { and, desc, eq, inArray, notInArray } from 'drizzle-orm';
import type { Share } from '@/lib/domain/split';
import type { Tx } from '../db/client';
import { splitEvents, splitExpenses, splitPayments, splitShares, tripMembers, users } from '../db/schema';

/** How much of the history is kept, and how much of it is sent. */
const EVENTS_KEPT = 1_000;
const EVENTS_SHOWN = 50;

/** The costs of a trip, the newest first, each with its shares. */
export async function findCosts(tx: Tx, tripId: string) {
  const costs = await tx
    .select()
    .from(splitExpenses)
    .where(eq(splitExpenses.tripId, tripId))
    .orderBy(desc(splitExpenses.createdAt), desc(splitExpenses.id));
  const rows = await tx
    .select({ expenseId: splitShares.expenseId, personId: splitShares.userId, shareMinor: splitShares.shareMinor })
    .from(splitShares)
    .where(inArray(splitShares.expenseId, costs.map(({ id }) => id)))
    .orderBy(splitShares.userId);
  const shares = new Map<string, Share[]>(costs.map(({ id }) => [id, []]));
  for (const { expenseId, ...share } of rows) shares.get(expenseId)?.push(share);
  return costs.map((cost) => ({ ...cost, shares: shares.get(cost.id)! }));
}
export type CostRow = Awaited<ReturnType<typeof findCosts>>[number];

export async function findCost(tx: Tx, tripId: string, id: string) {
  const [cost] = await tx
    .select()
    .from(splitExpenses)
    .where(and(eq(splitExpenses.tripId, tripId), eq(splitExpenses.id, id)));
  if (!cost) return undefined;
  const shares = await tx.select({ personId: splitShares.userId }).from(splitShares).where(eq(splitShares.expenseId, id));
  return { ...cost, personIds: shares.map(({ personId }) => personId) };
}

export function findPayments(tx: Tx, tripId: string) {
  return tx
    .select()
    .from(splitPayments)
    .where(eq(splitPayments.tripId, tripId))
    .orderBy(desc(splitPayments.createdAt), desc(splitPayments.id));
}

export function findEvents(tx: Tx, tripId: string) {
  const { id, kind, actorId, title, amountMinor, currency, oldAmountMinor, oldCurrency, fromId, toId, createdAt } = splitEvents;
  return tx
    .select({ id, kind, actorId, title, amountMinor, currency, oldAmountMinor, oldCurrency, fromId, toId, createdAt })
    .from(splitEvents)
    .where(eq(splitEvents.tripId, tripId))
    .orderBy(desc(splitEvents.createdAt), desc(splitEvents.id))
    .limit(EVENTS_SHOWN);
}

export async function addEvent(tx: Tx, values: typeof splitEvents.$inferInsert): Promise<void> {
  await tx.insert(splitEvents).values(values);
  const kept = tx
    .select({ id: splitEvents.id })
    .from(splitEvents)
    .where(eq(splitEvents.tripId, values.tripId))
    .orderBy(desc(splitEvents.createdAt), desc(splitEvents.id))
    .limit(EVENTS_KEPT);
  await tx.delete(splitEvents).where(and(eq(splitEvents.tripId, values.tripId), notInArray(splitEvents.id, kept)));
}

export async function replaceShares(tx: Tx, expenseId: string, shares: Share[]): Promise<void> {
  await tx.delete(splitShares).where(eq(splitShares.expenseId, expenseId));
  await tx.insert(splitShares).values(shares.map(({ personId, shareMinor }) => ({ expenseId, userId: personId, shareMinor })));
}

export async function memberIds(tx: Tx, tripId: string): Promise<Set<string>> {
  const rows = await tx.select({ id: tripMembers.userId }).from(tripMembers).where(eq(tripMembers.tripId, tripId));
  return new Set(rows.map(({ id }) => id));
}

/** Names by id, never email addresses. Deleted accounts are not in the answer. */
export async function findNames(tx: Tx, ids: string[]): Promise<Map<string, string>> {
  const rows = await tx.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids));
  return new Map(rows.map(({ id, name }) => [id, name]));
}

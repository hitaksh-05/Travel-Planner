import { and, asc, eq } from 'drizzle-orm';
import type { PrivateBudget } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { privateBudgets, privateExpenses } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { isId } from '../inputs';
import { asMember, requireTrip } from '../trips/mutate';
import type { TripRow } from '../trips/queries';
import { readTogether } from '../trips/view';
import { MAX_PRIVATE_EXPENSES, type NewPrivateExpense, type PrivateTarget } from './schemas';

/*
 * A member's own budget. Every query here has the id of the person asking in it,
 * and nothing else in the app reads these tables. Changing it leaves the trip's
 * version and time of change alone, so that others cannot notice either.
 */

const own = (table: typeof privateBudgets | typeof privateExpenses, tripId: string, userId: string) =>
  and(eq(table.tripId, tripId), eq(table.userId, userId));

export function getMyBudget(userId: string, tripId: string): Promise<PrivateBudget> {
  return readTogether(async (tx) => findMyBudget(tx, await requireTrip(tx, userId, tripId), userId));
}

export function setMyTarget(userId: string, tripId: string, { currency, targetMinor }: PrivateTarget): Promise<PrivateBudget> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    await open(tx, tripId, userId, currency);
    await tx.update(privateBudgets).set({ targetMinor }).where(own(privateBudgets, tripId, userId));
    return tidy(tx, trip, userId);
  });
}

export function addMyExpense(userId: string, tripId: string, input: NewPrivateExpense): Promise<PrivateBudget> {
  const { currency, ...expense } = input;
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    await open(tx, tripId, userId, currency);
    if ((await tx.$count(privateExpenses, own(privateExpenses, tripId, userId))) >= MAX_PRIVATE_EXPENSES) {
      throw new AppError('LIMIT_REACHED', { max: MAX_PRIVATE_EXPENSES });
    }
    await tx.insert(privateExpenses).values({ ...expense, tripId, userId });
    return findMyBudget(tx, trip, userId);
  });
}

export function removeMyExpense(userId: string, tripId: string, expenseId: string): Promise<PrivateBudget> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const removed = isId(expenseId)
      ? await tx
          .delete(privateExpenses)
          .where(and(own(privateExpenses, tripId, userId), eq(privateExpenses.id, expenseId)))
          .returning({ id: privateExpenses.id })
      : [];
    if (removed.length === 0) throw new AppError('NOT_FOUND');
    return tidy(tx, trip, userId);
  });
}

/** The first amount decides the currency. The trip's own may be another one by now. */
async function open(tx: Tx, tripId: string, userId: string, currency: string): Promise<void> {
  await tx.insert(privateBudgets).values({ tripId, userId, currency }).onConflictDoNothing();
  const [budget] = await tx.select().from(privateBudgets).where(own(privateBudgets, tripId, userId));
  if (budget.currency !== currency) badInput([{ path: 'currency', code: 'changed' }]);
}

/** Forgets a budget once it is empty, so that the next one starts in the trip's currency. */
async function tidy(tx: Tx, trip: TripRow, userId: string): Promise<PrivateBudget> {
  const budget = await findMyBudget(tx, trip, userId);
  if (budget.targetMinor !== null || budget.expenses.length > 0) return budget;
  await tx.delete(privateBudgets).where(own(privateBudgets, trip.id, userId));
  return { ...budget, currency: trip.currency };
}

async function findMyBudget(tx: Tx, trip: TripRow, userId: string): Promise<PrivateBudget> {
  const [budget] = await tx
    .select({ currency: privateBudgets.currency, targetMinor: privateBudgets.targetMinor })
    .from(privateBudgets)
    .where(own(privateBudgets, trip.id, userId));
  if (!budget) return { currency: trip.currency, targetMinor: null, expenses: [] };
  const expenses = await tx
    .select({ id: privateExpenses.id, title: privateExpenses.title, amountMinor: privateExpenses.amountMinor })
    .from(privateExpenses)
    .where(own(privateExpenses, trip.id, userId))
    .orderBy(asc(privateExpenses.createdAt), asc(privateExpenses.id));
  return { ...budget, expenses };
}

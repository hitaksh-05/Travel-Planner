import type { Category } from '@/lib/domain/budget';
import type { TripView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { AppError } from '../errors';
import { badInput } from '../http';
import { isId } from '../inputs';
import { countExpenses, deleteExpenseRow, findExpense, insertExpense, updateExpenseRow } from './moneyQueries';
import { mutateTrip } from './mutate';
import { updateTripRow } from './queries';
import { MAX_EXPENSES, type EstimateChanges, type ExpenseChanges, type NewExpense } from './schemas';

export function addExpense(userId: string, tripId: string, input: NewExpense): Promise<TripView> {
  const { version, replaceEstimate, ...expense } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    if ((await countExpenses(tx, tripId)) >= MAX_EXPENSES) throw new AppError('LIMIT_REACHED', { max: MAX_EXPENSES });
    await insertExpense(tx, { ...expense, tripId });
    if (replaceEstimate) await dropEstimate(tx, tripId, expense.category);
  });
}

export function updateExpense(
  userId: string,
  tripId: string,
  expenseId: string,
  input: ExpenseChanges,
): Promise<TripView> {
  const { version, replaceEstimate, ...changes } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    const expense = await requireExpense(tx, tripId, expenseId);
    if (Object.keys(changes).length > 0) await updateExpenseRow(tx, expense.id, changes);
    if (replaceEstimate) await dropEstimate(tx, tripId, changes.category ?? expense.category);
  });
}

/** Leaves the estimates as they are; only the traveller switches one on again. */
export function removeExpense(userId: string, tripId: string, expenseId: string, version: number): Promise<TripView> {
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    await deleteExpenseRow(tx, (await requireExpense(tx, tripId, expenseId)).id);
  });
}

export function updateEstimates(userId: string, tripId: string, input: EstimateChanges): Promise<TripView> {
  const { version, accommodation, food } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx) => {
    if (accommodation === undefined && food === undefined) return;
    await updateTripRow(tx, tripId, { estimateAccommodation: accommodation, estimateFood: food });
  });
}

/** Only accommodation and food have an estimate. */
async function dropEstimate(tx: Tx, tripId: string, category: Category): Promise<void> {
  if (category === 'accommodation') await updateTripRow(tx, tripId, { estimateAccommodation: false });
  else if (category === 'food') await updateTripRow(tx, tripId, { estimateFood: false });
  else badInput([{ path: 'replaceEstimate', code: 'no_estimate' }]);
}

async function requireExpense(tx: Tx, tripId: string, id: string) {
  const expense = isId(id) ? await findExpense(tx, tripId, id) : undefined;
  if (!expense) throw new AppError('NOT_FOUND');
  return expense;
}

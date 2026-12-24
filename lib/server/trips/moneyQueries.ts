import { and, eq, isNotNull, sql } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { expenses, plannedActivities, stops, tripLegs } from '../db/schema';

export async function countExpenses(tx: Tx, tripId: string): Promise<number> {
  return tx.$count(expenses, eq(expenses.tripId, tripId));
}

/** An expense of this trip. */
export async function findExpense(tx: Tx, tripId: string, id: string) {
  const [row] = await tx
    .select({ id: expenses.id, category: expenses.category })
    .from(expenses)
    .where(and(eq(expenses.tripId, tripId), eq(expenses.id, id)));
  return row;
}

export async function insertExpense(tx: Tx, values: typeof expenses.$inferInsert): Promise<void> {
  await tx.insert(expenses).values(values);
}

export async function updateExpenseRow(
  tx: Tx,
  id: string,
  values: Partial<typeof expenses.$inferInsert>,
): Promise<void> {
  await tx.update(expenses).set(values).where(eq(expenses.id, id));
}

export async function deleteExpenseRow(tx: Tx, id: string): Promise<void> {
  await tx.delete(expenses).where(eq(expenses.id, id));
}

/** Passes the cost of every activity and leg and the amount of every expense of a trip through `convert`. */
export async function convertAmounts(tx: Tx, tripId: string, convert: (minor: number) => number): Promise<void> {
  const costs = await tx
    .select({ id: plannedActivities.id, minor: plannedActivities.costMinor })
    .from(plannedActivities)
    .innerJoin(stops, eq(stops.id, plannedActivities.stopId))
    .where(eq(stops.tripId, tripId));
  const spent = await tx
    .select({ id: expenses.id, minor: expenses.amountMinor })
    .from(expenses)
    .where(eq(expenses.tripId, tripId));
  const travel = (
    await tx
      .select({ id: tripLegs.fromStopId, minor: tripLegs.costMinor })
      .from(tripLegs)
      .where(and(eq(tripLegs.tripId, tripId), isNotNull(tripLegs.costMinor)))
  ).map(({ id, minor }) => ({ id, minor: minor! }));

  const converted = (rows: { id: string; minor: number }[]) =>
    sql`unnest(${sql.param(rows.map(({ id }) => id))}::uuid[],
      ${sql.param(rows.map(({ minor }) => convert(minor)))}::bigint[]) as converted (id, minor)`;
  await tx.execute(sql`
    update ${plannedActivities} set cost_minor = converted.minor
    from ${converted(costs)} where ${plannedActivities.id} = converted.id`);
  await tx.execute(sql`
    update ${expenses} set amount_minor = converted.minor
    from ${converted(spent)} where ${expenses.id} = converted.id`);
  await tx.execute(sql`
    update ${tripLegs} set cost_minor = converted.minor
    from ${converted(travel)} where ${tripLegs.fromStopId} = converted.id`);
}

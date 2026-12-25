import { inArray, sql } from 'drizzle-orm';
import type { DateStr } from '@/lib/domain/dates';
import { getDb, type Tx } from '../db/client';
import { exchangeRates } from '../db/schema';

/** The stored rates by currency. Currencies without one are left out. */
export async function findRates(
  currencies: string[],
  db: Pick<Tx, 'select'> = getDb(),
): Promise<Map<string, { rate: number; date: DateStr }>> {
  const rows = await db.select().from(exchangeRates).where(inArray(exchangeRates.currency, currencies));
  return new Map(rows.map(({ currency, rate, date }) => [currency, { rate, date }]));
}

/** Stores all of these rates or, if that fails, none. */
export async function saveRates(date: DateStr, perInr: Record<string, number>): Promise<void> {
  await getDb()
    .insert(exchangeRates)
    .values(Object.entries(perInr).map(([currency, rate]) => ({ currency, rate, date })))
    .onConflictDoUpdate({
      target: exchangeRates.currency,
      set: { rate: sql`excluded.rate`, date: sql`excluded.date` },
    });
}

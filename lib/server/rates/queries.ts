import { eq } from 'drizzle-orm';
import type { DateStr } from '@/lib/domain/dates';
import { getDb } from '../db/client';
import { exchangeRates } from '../db/schema';

export async function findRate(currency: string): Promise<{ rate: number; date: DateStr } | undefined> {
  const [row] = await getDb()
    .select({ rate: exchangeRates.rate, date: exchangeRates.date })
    .from(exchangeRates)
    .where(eq(exchangeRates.currency, currency));
  return row;
}

import { FALLBACK_RATES } from '@/lib/data/fallbackRates';
import type { DateStr } from '@/lib/domain/dates';
import { AppError } from '../errors';
import { findRate } from './queries';

/** Units of the currency per 1 INR. Call it before starting a transaction, because it uses its own connection. */
export async function latestInrRate(currency: string): Promise<{ rate: number; date: DateStr }> {
  const stored = await findRate(currency);
  if (stored) return stored;
  const { date, perInr } = FALLBACK_RATES;
  if (!Object.hasOwn(perInr, currency)) throw new AppError('RATES_UNAVAILABLE');
  return { rate: perInr[currency], date };
}

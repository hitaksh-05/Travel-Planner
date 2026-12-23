import { FALLBACK_RATES } from '@/lib/data/fallbackRates';
import type { DateStr } from '@/lib/domain/dates';
import { CURRENCIES } from '@/lib/domain/money';
import type { Tx } from '../db/client';
import { AppError } from '../errors';
import { describeError, logger } from '../logger';
import { downloadEcbRates, parseEcbRates } from './ecb';
import { findRates, saveRates } from './queries';

export interface InrRate {
  /** Units of the currency per 1 INR. */
  rate: number;
  date: DateStr;
}

/** Call it before starting a transaction, because it uses its own connection. */
export async function latestInrRate(currency: string): Promise<InrRate> {
  return pickRate(await findRates([currency]), currency);
}

/** The latest rate between two currencies, and that of `to` per rupee. Reads both at once, so they belong together. */
export async function latestRateBetween(tx: Tx, from: string, to: string): Promise<{ rate: number; inrRate: number }> {
  const stored = await findRates([from, to], tx);
  const inrRate = pickRate(stored, to).rate;
  return { rate: inrRate / pickRate(stored, from).rate, inrRate };
}

/** The stored rate, else the one shipped with the app. */
function pickRate(stored: Map<string, InrRate>, currency: string): InrRate {
  const found = stored.get(currency);
  if (found) return found;
  const { date, perInr } = FALLBACK_RATES;
  if (!Object.hasOwn(perInr, currency)) throw new AppError('RATES_UNAVAILABLE');
  return { rate: perInr[currency], date };
}

/** Replaces the stored rates with the bank's latest. If that fails, the old ones stay. */
export async function refreshRates(): Promise<{ date: DateStr; currencies: number }> {
  const { date, perInr } = await readBankRates();
  const missing = CURRENCIES.filter((currency) => !(currency in perInr));
  if (missing.length > 0) logger.warn('exchange_rates_missing', { currencies: missing });
  await saveRates(date, perInr);
  return { date, currencies: Object.keys(perInr).length };
}

async function readBankRates() {
  try {
    return parseEcbRates(await downloadEcbRates());
  } catch (error) {
    logger.error('exchange_rates_failed', { error: describeError(error) });
    throw new AppError('RATES_UNAVAILABLE');
  }
}

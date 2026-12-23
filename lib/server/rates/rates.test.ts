import { beforeAll, describe, expect, it } from 'vitest';
import { FALLBACK_RATES } from '@/lib/data/fallbackRates';
import { isDateStr } from '@/lib/domain/dates';
import { CURRENCIES } from '@/lib/domain/money';
import type { Db } from '../db/client';
import { exchangeRates } from '../db/schema';
import { testDb } from '../testing';
import { latestInrRate } from './service';

let db: Db;
beforeAll(async () => {
  ({ db } = await testDb());
});

describe('the latest rate', () => {
  it('is the stored one, else the shipped one', async () => {
    expect(await latestInrRate('USD')).toEqual({ rate: FALLBACK_RATES.perInr.USD, date: FALLBACK_RATES.date });
    await db.insert(exchangeRates).values({ currency: 'USD', rate: 0.0123, date: '2027-01-02' });
    expect(await latestInrRate('USD')).toEqual({ rate: 0.0123, date: '2027-01-02' });
  });

  it('is refused for a currency without one', async () => {
    await expect(latestInrRate('XXX')).rejects.toMatchObject({ code: 'RATES_UNAVAILABLE' });
    await expect(latestInrRate('constructor')).rejects.toMatchObject({ code: 'RATES_UNAVAILABLE' });
  });

  it('ships for every currency', () => {
    expect(Object.keys(FALLBACK_RATES.perInr).sort()).toEqual([...CURRENCIES].sort());
    for (const rate of Object.values(FALLBACK_RATES.perInr)) expect(rate).toBeGreaterThan(0);
    expect(FALLBACK_RATES.perInr.INR).toBe(1);
    expect(isDateStr(FALLBACK_RATES.date)).toBe(true);
  });
});

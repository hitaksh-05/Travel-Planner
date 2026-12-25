import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as refreshRoute } from '@/app/api/v1/jobs/exchange-rates/route';
import { FALLBACK_RATES } from '@/lib/data/fallbackRates';
import { isDateStr } from '@/lib/domain/dates';
import { CURRENCIES } from '@/lib/domain/money';
import type { Db } from '../db/client';
import { exchangeRates } from '../db/schema';
import * as settings from '../env';
import { callRoute, testDb } from '../testing';
import { parseEcbRates } from './ecb';
import { latestInrRate } from './service';

/** In the bank's documented format, with made-up but plausible rates. */
const SAMPLE = readFileSync(fileURLToPath(new URL('./eurofxref-daily.sample.xml', import.meta.url)), 'utf8');

let db: Db;
let reset: () => Promise<void>;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(() => reset());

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

describe('the daily job', () => {
  const secret = settings.env().CRON_SECRET!;
  const old = { currency: 'USD', rate: 0.0123, date: '2026-01-02' };
  const download = vi.spyOn(globalThis, 'fetch');
  const errors = vi.spyOn(console, 'error');
  const warnings = vi.spyOn(console, 'warn');
  beforeEach(async () => {
    download.mockReset().mockImplementation(async () => new Response(SAMPLE));
    errors.mockReset();
    warnings.mockReset();
    await db.insert(exchangeRates).values(old);
  });
  afterEach(() => {
    // Whatever happened, the secret is not in the logs.
    const logged = JSON.stringify([...errors.mock.calls, ...warnings.mock.calls]);
    expect(logged).not.toContain(secret);
  });

  const run = (authorization: string | undefined = `Bearer ${secret}`) => callRoute(refreshRoute, { authorization });
  const stored = async () =>
    Object.fromEntries((await db.select().from(exchangeRates)).map(({ currency, ...rest }) => [currency, rest]));

  it('stores the rate of every currency per rupee', async () => {
    expect(await run()).toMatchObject({ status: 200, json: { date: '2026-12-22', currencies: 30 } });
    const rates = await stored();
    expect(Object.keys(rates).sort()).toEqual([...CURRENCIES].sort());
    expect(rates.USD).toEqual({ rate: 1.0683 / 99.2015, date: '2026-12-22' });
    expect(rates.EUR.rate).toBe(1 / 99.2015);
    expect(rates.INR.rate).toBe(1);
    expect(await latestInrRate('JPY')).toEqual({ rate: 172.71 / 99.2015, date: '2026-12-22' });
    expect(errors).not.toHaveBeenCalled();
    expect(warnings).not.toHaveBeenCalled();

    const [address, options] = download.mock.calls[0];
    expect(address).toBe('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml');
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    // Safe to repeat.
    expect((await run()).status).toBe(200);
    expect(await stored()).toEqual(rates);
  });

  it('reads a file with spaces around its equals signs', async () => {
    download.mockImplementation(
      async () => new Response(SAMPLE.replace(/\b(time|currency|rate)=/g, '$1 = ').replace("currency = 'USD'", "currency\n=\t'USD'")),
    );
    expect(await run()).toMatchObject({ status: 200, json: { date: '2026-12-22', currencies: 30 } });
    expect((await stored()).USD.rate).toBe(1.0683 / 99.2015);
  });

  it('gives up after 10 seconds', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await run();
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });

  it.each([
    ['a wrong secret', 'Bearer wrong'],
    ['no secret', ''],
    ['no scheme', secret],
    ['a longer secret', `Bearer ${secret}x`],
    ['only the scheme', 'Bearer '],
    ['another scheme', `Basic ${secret}`],
    ['the text undefined', 'Bearer undefined'],
  ])('refuses %s', async (_, authorization) => {
    const reply = await run(authorization);
    expect(reply).toMatchObject({ status: 401, json: { error: { code: 'LOGIN_REQUIRED' } } });
    expect((await callRoute(refreshRoute, {})).status).toBe(401);
    expect(download).not.toHaveBeenCalled();
  });

  it.each(['Bearer undefined', 'Bearer ', 'Bearer', '', undefined])(
    'refuses everyone when the server has no secret (%j)',
    async (authorization) => {
      const env = vi.spyOn(settings, 'env').mockReturnValue({ ...settings.env(), CRON_SECRET: undefined });
      try {
        expect((await callRoute(refreshRoute, { authorization })).status).toBe(401);
        expect(download).not.toHaveBeenCalled();
      } finally {
        env.mockRestore();
      }
    },
  );

  const swap = (from: string, to: string) => {
    expect(SAMPLE).toContain(from);
    return async () => new Response(SAMPLE.replace(from, to));
  };
  it.each<[string, () => Promise<Response>]>([
    ['no connection', () => Promise.reject(new TypeError('fetch failed'))],
    ['a timeout', () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))],
    ['a server error', async () => new Response(SAMPLE, { status: 500 })],
    ['an empty file', async () => new Response('')],
    ['a web page', async () => new Response('<!DOCTYPE html><html><body>Maintenance</body></html>')],
    ['a file cut short', async () => new Response(SAMPLE.slice(0, SAMPLE.indexOf("currency='INR'") + 40))],
    ['no date', swap("time='2026-12-22'", '')],
    ['an impossible date', swap('2026-12-22', '2026-02-30')],
    ['no rupee', swap("<Cube currency='INR' rate='99.2015'/>", '')],
    ['a rate of zero', swap("'1.0683'", "'0'")],
    ['a negative rate', swap("'1.0683'", "'-1.0683'")],
    ['a rate that is not a number', swap("'1.0683'", "'N/A'")],
    ['a broken row', swap("rate='1.0683'/>", 'rate=')],
    ['a currency listed twice', swap("currency='JPY'", "currency='USD'")],
    ['a row with its attributes the other way round', swap("currency='USD' rate='1.0683'", "rate='1.0683' currency='USD'")],
    ['spaces inside a rate', swap("'1.0683'", "'1 .0683'")],
    ['a row without its equals sign', swap("rate='1.0683'", "rate '1.0683'")],
    ['a misspelt row', swap("<Cube currency='USD'", "<Cub currency='USD'")],
    ['a row in a comment', swap("<Cube currency='USD' rate='1.0683'/>", "<!-- <Cube currency='USD' rate='1.0683'/> -->")],
    ['all rows in a comment', async () => new Response(SAMPLE.replace('<Cube>', '<!--<Cube>').replace('</gesmes:Envelope>', '--></gesmes:Envelope>'))],
    ['rows after the dated block is closed early', swap("<Cube currency='ZAR'", "</Cube><Cube currency='ZAR'")],
    ['only a rupee row', async () => new Response(SAMPLE.replace(/<Cube currency='(?!INR)[A-Z]{3}' rate='[^']*'\/>/g, ''))],
    ['a rate too large to hold', swap("'1.0683'", `'1${'0'.repeat(400)}'`)],
    ['a rupee rate too small to divide by', swap("'99.2015'", `'0.${'0'.repeat(320)}1'`)],
  ])('keeps the old rates and reports an error after %s', async (_, answer) => {
    download.mockImplementation(answer);
    expect(await run()).toMatchObject({ status: 503, json: { error: { code: 'RATES_UNAVAILABLE' } } });
    expect(await stored()).toEqual({ USD: { rate: old.rate, date: old.date } });
    expect(errors).toHaveBeenCalledOnce();
    expect(errors.mock.calls[0][0]).toContain('exchange_rates_failed');
  });

  it('keeps the old rates and reports an error when they cannot be saved', async () => {
    await db.execute(sql`alter table app.exchange_rates add constraint test_refuse check (rate > 1000) not valid`);
    try {
      expect(await run()).toMatchObject({ status: 503, json: { error: { code: 'RATES_UNAVAILABLE' } } });
      expect(await stored()).toEqual({ USD: { rate: old.rate, date: old.date } });
      expect(errors).toHaveBeenCalledOnce();
      expect(errors.mock.calls[0][0]).toContain('exchange_rates_failed');
    } finally {
      await db.execute(sql`alter table app.exchange_rates drop constraint test_refuse`);
    }
  });

  it('keeps the last rate of a currency the bank no longer lists, with a warning', async () => {
    download.mockImplementation(swap("<Cube currency='USD' rate='1.0683'/>", ''));
    expect(await run()).toMatchObject({ status: 200, json: { currencies: 29 } });
    expect((await stored()).USD).toEqual({ rate: old.rate, date: old.date });
    expect(warnings).toHaveBeenCalledOnce();
    expect(warnings.mock.calls[0][0]).toContain('"currencies":["USD"]');
  });

  it('ignores currencies the app does not have', () => {
    const { perInr } = parseEcbRates(SAMPLE.replace("currency='USD'", "currency='XYZ'"));
    expect(Object.keys(perInr)).not.toContain('XYZ');
  });
});

import { sql } from 'drizzle-orm';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/lib/server/db/client';
import { testDb } from '@/lib/server/testing';
import { prepareRelease } from './prepareRelease';

let db: Db;
beforeAll(async () => {
  ({ db } = await testDb());
});
afterEach(() => db.execute(sql`comment on schema app is null`));

const settings: Record<string, string | undefined> = {
  ...process.env,
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_USER: 'user',
  SMTP_PASS: 'pass',
};
const production = { ...settings, VERCEL_ENV: 'production' };
const preview = { ...settings, VERCEL_ENV: 'preview' };
const cityCount = async () => (await db.execute(sql`select count(*)::int as n from app.cities`)).rows[0].n;

describe('prepareRelease', () => {
  // The first time, it loads all towns.
  it('fills a database, for production and for a preview with its own', async () => {
    for (const source of [preview, production]) {
      await db.execute(sql`truncate app.cities cascade`);
      expect(await prepareRelease(source)).toBe('ready');
      expect(await cityCount()).toBeGreaterThan(30);
    }
  }, 120_000);

  it('refuses a preview that would change or use the production database', async () => {
    await prepareRelease(production);
    await db.execute(sql`truncate app.cities cascade`);
    await expect(prepareRelease(preview)).rejects.toThrow('production database');
    const other = new URL(settings.DIRECT_URL!);
    other.pathname = '/postgres';
    await expect(prepareRelease({ ...preview, DIRECT_URL: other.href })).rejects.toThrow('production database');
    expect(await cityCount()).toBe(0);
  });

  it('changes nothing for a preview without a database', async () => {
    expect(await prepareRelease({ VERCEL_ENV: 'preview' })).toBe('skipped');
  });

  it('stops a release with missing settings or outside Vercel', async () => {
    await expect(prepareRelease({ ...production, SMTP_PASS: '' })).rejects.toThrow('SMTP_PASS');
    await expect(prepareRelease({ ...production, DIRECT_URL: '' })).rejects.toThrow('DIRECT_URL');
    await expect(prepareRelease(settings)).rejects.toThrow('on Vercel');
  });
});

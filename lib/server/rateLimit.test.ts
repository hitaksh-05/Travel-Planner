import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from './db/client';
import { rateLimits } from './db/schema';
import { AppError } from './errors';
import { rateLimit } from './rateLimit';
import { testDb } from './testing';

let db: Db;
beforeAll(async () => {
  ({ db } = await testDb());
});

const opts = { max: 5, windowSec: 60 };

describe('rateLimit', () => {
  it('counts exactly across simultaneous connections', async () => {
    const attempts = await Promise.allSettled(Array.from({ length: 12 }, () => rateLimit('login', 'a', opts)));
    // The pool really did open more than one connection.
    expect(db.$client.totalCount).toBeGreaterThan(1);
    expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(5);
  });

  it('says how long to wait, and keeps names and keys apart', async () => {
    const error = await rateLimit('login', 'a', opts).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    const { code, details } = error as AppError & { details: { retryAfterSec: number } };
    expect(code).toBe('RATE_LIMITED');
    expect(details.retryAfterSec).toBeGreaterThan(0);
    expect(details.retryAfterSec).toBeLessThanOrEqual(60);
    await expect(rateLimit('login', 'b', opts)).resolves.toBeUndefined();
    await expect(rateLimit('reset', 'a', opts)).resolves.toBeUndefined();
  });

  it('starts again after the window', async () => {
    await db.update(rateLimits).set({ resetsAt: sql`now() - interval '1 second'` });
    await expect(rateLimit('login', 'a', opts)).resolves.toBeUndefined();
  });

  it('does not store the key in readable form', async () => {
    await rateLimit('login', 'person@example.test', opts);
    expect(JSON.stringify(await db.select().from(rateLimits))).not.toContain('person');
  });
});

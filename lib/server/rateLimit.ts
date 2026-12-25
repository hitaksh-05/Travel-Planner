import { createHmac } from 'node:crypto';
import { and, eq, gt, gte, lt, sql } from 'drizzle-orm';
import { getDb } from './db/client';
import { rateLimits } from './db/schema';
import { env } from './env';
import { AppError } from './errors';

const WAIT_SEC = sql<number>`ceil(extract(epoch from ${rateLimits.resetsAt} - now()))::int`;

const idOf = (name: string, key: string): string =>
  `${name}:${createHmac('sha256', env().AUTH_SECRET).update(key).digest('base64url')}`;

/**
 * Counts one attempt and throws RATE_LIMITED, with `retryAfterSec`, once there
 * are more than `max` in the window. Counts live in the database, so all server
 * instances share them. Keys are stored hashed.
 */
export async function rateLimit(name: string, key: string, opts: { max: number; windowSec: number }): Promise<void> {
  const db = getDb();
  const id = idOf(name, key);
  const newEnd = sql`now() + make_interval(secs => ${opts.windowSec})`;
  const expired = sql`${rateLimits.resetsAt} <= now()`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key: id, count: 1, resetsAt: newEnd })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        resetsAt: sql`case when ${expired} then ${newEnd} else ${rateLimits.resetsAt} end`,
      },
    })
    .returning({
      count: rateLimits.count,
      waitSec: WAIT_SEC,
    });

  // Now and then, clear out finished windows so that the table stays small.
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.resetsAt, sql`now()`));

  if (row.count > opts.max) throw new AppError('RATE_LIMITED', { retryAfterSec: Math.max(1, row.waitSec) });
}

/** Throws as `rateLimit` would for one more attempt, but counts none. */
export async function checkLimit(name: string, key: string, { max }: { max: number }): Promise<void> {
  const [row] = await getDb()
    .select({ waitSec: WAIT_SEC })
    .from(rateLimits)
    .where(and(eq(rateLimits.key, idOf(name, key)), gte(rateLimits.count, max), gt(rateLimits.resetsAt, sql`now()`)));
  if (row) throw new AppError('RATE_LIMITED', { retryAfterSec: Math.max(1, row.waitSec) });
}

/** The same for work that can be left out. False instead of an error. */
export async function isAllowed(...attempt: Parameters<typeof rateLimit>): Promise<boolean> {
  try {
    await rateLimit(...attempt);
    return true;
  } catch (error) {
    if (error instanceof AppError && error.code === 'RATE_LIMITED') return false;
    throw error;
  }
}

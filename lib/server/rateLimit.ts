import { createHmac } from 'node:crypto';
import { lt, sql } from 'drizzle-orm';
import { getDb } from './db/client';
import { rateLimits } from './db/schema';
import { env } from './env';
import { AppError } from './errors';

/**
 * Counts one attempt and throws RATE_LIMITED, with `retryAfterSec`, once there
 * are more than `max` in the window. Counts live in the database, so all server
 * instances share them. Keys are stored hashed.
 */
export async function rateLimit(name: string, key: string, opts: { max: number; windowSec: number }): Promise<void> {
  const db = getDb();
  const id = `${name}:${createHmac('sha256', env().AUTH_SECRET).update(key).digest('base64url')}`;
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
      waitSec: sql<number>`ceil(extract(epoch from ${rateLimits.resetsAt} - now()))::int`,
    });

  // Now and then, clear out finished windows so that the table stays small.
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.resetsAt, sql`now()`));

  if (row.count > opts.max) throw new AppError('RATE_LIMITED', { retryAfterSec: Math.max(1, row.waitSec) });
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

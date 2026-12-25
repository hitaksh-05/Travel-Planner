import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from './env';
import { AppError } from './errors';

/** Lets only the scheduler through. Without a CRON_SECRET, nobody gets in. */
export function requireJobSecret(headers: Headers): void {
  const { CRON_SECRET } = env();
  const given = headers.get('authorization');
  if (!CRON_SECRET || !given || !sameText(given, `Bearer ${CRON_SECRET}`)) throw new AppError('LOGIN_REQUIRED');
}

/** Takes the same time wherever the texts differ. Hashing makes them equally long. */
function sameText(a: string, b: string): boolean {
  const [hashA, hashB] = [a, b].map((text) => createHash('sha256').update(text).digest());
  return timingSafeEqual(hashA, hashB);
}

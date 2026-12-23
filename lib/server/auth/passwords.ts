import { verifyPassword } from 'better-auth/crypto';
import { and, eq, ne } from 'drizzle-orm';
import { getDb } from '../db/client';
import { accounts, sessions, users } from '../db/schema';
import { AppError } from '../errors';
import { rateLimit } from '../rateLimit';

const QUARTER_HOUR = 15 * 60;

/** The stored hash of an account's password. It changes with every new password. */
export async function findPasswordHash(email: string): Promise<string | null> {
  const [account] = await getDb()
    .select({ hash: accounts.password })
    .from(accounts)
    .innerJoin(users, eq(users.id, accounts.userId))
    .where(and(eq(users.email, email), eq(accounts.providerId, 'credential')));
  return account?.hash ?? null;
}

/** Checks a logged-in person's password and returns its hash. */
export async function requirePassword(user: { id: string; email: string }, password: string): Promise<string> {
  await limitPasswordChecks(user.id);
  const hash = await findPasswordHash(user.email);
  if (!hash || !(await verifyPassword({ hash, password }))) throw new AppError('WRONG_PASSWORD');
  return hash;
}

/** Someone using a stolen session must not be able to guess the password. */
export async function limitPasswordChecks(userId: string): Promise<void> {
  await rateLimit('password-check', userId, { max: 10, windowSec: QUARTER_HOUR });
}

/**
 * Call after a new password is stored. Better Auth ends the sessions that exist
 * when it starts storing; this ends those of logins that finished meanwhile.
 */
export async function endSessions(userId: string, exceptToken?: string | null): Promise<void> {
  await getDb()
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), exceptToken ? ne(sessions.token, exceptToken) : undefined));
}

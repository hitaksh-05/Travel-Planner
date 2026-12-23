import { verifyPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import type { Me } from '@/lib/domain/types';
import { getDb } from '../db/client';
import { accounts, users, verifications } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { describeError, logger } from '../logger';
import { requireEmailQuota, sendLink } from '../mail/service';
import { getMe } from '../profile/service';
import { rateLimit } from '../rateLimit';
import { atLeast } from './atLeast';
import { copyCookies, getAuth, withAuthErrors } from './betterAuth';
import { allLinksOf, createEmailLink, deleteResetAndChangeLinks, followEmailLink } from './links';
import type { SessionUser } from './session';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;
/** Longer than sending an email normally takes. */
const RESET_REPLY_MS = 3_000;

/**
 * Creates an account and logs in. The account is kept when its confirmation
 * email cannot be sent; `emailSent` is then false.
 */
export async function signUp(
  input: { name: string; email: string; password: string; returnTo: string | null },
  reply: Headers,
): Promise<{ me: Me; emailSent: boolean }> {
  const { returnTo, ...body } = input;
  const { headers, response } = await withAuthErrors(() =>
    getAuth().api.signUpEmail({ body, returnHeaders: true }),
  ).catch(async (error: unknown) => {
    // Two sign-ups at the same moment: the slower one is refused by the database.
    if (!(error instanceof AppError) && (await isTaken(body.email))) throw new AppError('EMAIL_TAKEN');
    throw error;
  });
  copyCookies(headers, reply);

  const { id, email } = response.user;
  const emailSent = await sendConfirmation({ id, email }, returnTo).then(
    () => true,
    (error: unknown) => {
      logger.warn('confirmation_not_sent', { error: describeError(error) });
      return false;
    },
  );
  return { me: await getMe(id), emailSent };
}

export async function logIn(input: { email: string; password: string }, reply: Headers): Promise<{ me: Me }> {
  // Counted whether or not the account exists, so that the limit does not reveal it.
  await rateLimit('login-account', input.email, { max: 10, windowSec: QUARTER_HOUR });
  const { headers, response } = await withAuthErrors(() =>
    getAuth().api.signInEmail({ body: input, returnHeaders: true }),
  );
  copyCookies(headers, reply);
  return { me: await getMe(response.user.id) };
}

/** Ends the session on the server and removes the cookie. */
export async function logOut(headers: Headers, reply: Headers): Promise<void> {
  const result = await getAuth().api.signOut({ headers, returnHeaders: true });
  copyCookies(result.headers, reply);
}

/** Answers the same, and as fast, whether or not the account exists. */
export async function requestPasswordReset(input: { email: string; returnTo: string | null }): Promise<void> {
  await rateLimit('reset-account', input.email, { max: 5, windowSec: HOUR });
  await requireEmailQuota();
  await atLeast(RESET_REPLY_MS, async () => {
    try {
      await getAuth().api.requestPasswordReset({
        body: { email: input.email, redirectTo: input.returnTo ?? undefined },
      });
    } catch (error) {
      logger.error('reset_not_sent', { error: describeError(error) });
    }
  });
}

/** Sets a new password from an emailed link and ends every session. */
export async function resetPassword(input: { token: string; password: string }): Promise<void> {
  await withAuthErrors(() =>
    getAuth().api.resetPassword({ body: { token: input.token, newPassword: input.password } }),
  );
}

/** Ends every other session, and gives this one a new cookie. */
export async function changePassword(
  user: SessionUser,
  input: { currentPassword: string; newPassword: string },
  headers: Headers,
  reply: Headers,
): Promise<void> {
  await limitPasswordChecks(user.id);
  const result = await withAuthErrors(() =>
    getAuth().api.changePassword({ body: { ...input, revokeOtherSessions: true }, headers, returnHeaders: true }),
  );
  copyCookies(result.headers, reply);
  await deleteResetAndChangeLinks(user);
}

/** Emails the new address. Nothing changes until its link is followed. */
export async function requestEmailChange(
  user: SessionUser,
  input: { email: string; returnTo: string | null },
): Promise<void> {
  if (input.email === user.email) badInput([{ path: 'email', code: 'unchanged' }]);
  // The answer reveals which addresses are taken, so it cannot be asked without end.
  await rateLimit('change-email', user.id, { max: 10, windowSec: HOUR });
  if (await isTaken(input.email)) throw new AppError('EMAIL_TAKEN');
  const token = await createEmailLink(user, input.email);
  await sendLink('change', { userId: user.id, to: input.email }, '/confirm-email', {
    token,
    returnTo: input.returnTo,
  });
}

/** Does nothing when the address is confirmed already. */
export async function resendConfirmation(user: SessionUser, returnTo: string | null): Promise<void> {
  if (!user.emailConfirmed) await sendConfirmation(user, returnTo);
}

/** Works in any browser, logged in or not. */
export async function confirmEmail(token: string): Promise<void> {
  await followEmailLink(token);
}

/** Removes the person, and with them their sessions, trips and saved places. */
export async function deleteAccount(
  user: SessionUser,
  password: string,
  headers: Headers,
  reply: Headers,
): Promise<void> {
  await limitPasswordChecks(user.id);
  const [account] = await getDb()
    .select({ hash: accounts.password })
    .from(accounts)
    .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, 'credential')));
  if (!account?.hash || !(await verifyPassword({ hash: account.hash, password }))) {
    throw new AppError('WRONG_PASSWORD');
  }
  await getDb().transaction(async (tx) => {
    await tx.delete(verifications).where(allLinksOf(user.id));
    await tx.delete(users).where(eq(users.id, user.id));
  });
  await logOut(headers, reply);
}

/** Someone using a stolen session must not be able to guess the password. */
async function limitPasswordChecks(userId: string): Promise<void> {
  await rateLimit('password-check', userId, { max: 10, windowSec: QUARTER_HOUR });
}

async function sendConfirmation(user: { id: string; email: string }, returnTo: string | null): Promise<void> {
  const token = await createEmailLink(user, user.email);
  await sendLink('confirm', { userId: user.id, to: user.email }, '/confirm-email', { token, returnTo });
}

async function isTaken(email: string): Promise<boolean> {
  return (await getDb().$count(users, eq(users.email, email))) > 0;
}

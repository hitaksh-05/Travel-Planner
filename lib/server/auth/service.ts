import { eq } from 'drizzle-orm';
import type { Locale } from '@/lib/domain/locale';
import type { Me } from '@/lib/domain/types';
import { afterReply } from '../background';
import { getDb } from '../db/client';
import { sessions, users, verifications } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { describeError, logger } from '../logger';
import {
  emailLocale,
  limitNetwork,
  requestLanguage,
  requireEmailQuota,
  reserveEmails,
  sendChangeNotice,
  sendLink,
} from '../mail/service';
import { getMe } from '../profile/service';
import { rateLimit } from '../rateLimit';
import { copyCookies, getAuth, withAuthErrors } from './betterAuth';
import { allLinksOf, clearLinks, createChangeLink, createConfirmLink, followEmailLink } from './links';
import { endSessions, findPasswordHash, limitPasswordChecks, requirePassword } from './passwords';
import type { SessionUser } from './session';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;

/**
 * Creates an account and logs in. The account is kept when its confirmation
 * email cannot be sent; `emailSent` is then false.
 */
export async function signUp(
  input: { name: string; email: string; password: string; returnTo: string | null },
  network: string,
  reply: Headers,
  locale: Locale,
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
  await getDb().update(users).set({ locale }).where(eq(users.id, id));
  const emailSent = await sendConfirmation({ id, email }, returnTo, network, locale).then(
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
  const passwordHash = await findPasswordHash(input.email);
  const { headers, response } = await withAuthErrors(() =>
    getAuth().api.signInEmail({ body: input, returnHeaders: true }),
  );
  // A new password stored during this login ended all sessions, perhaps just before this one began.
  if ((await findPasswordHash(input.email)) !== passwordHash) {
    await endSession(response.token);
    throw new AppError('LOGIN_FAILED');
  }
  copyCookies(headers, reply);
  return { me: await getMe(response.user.id) };
}

/** Ends the session on the server, then removes the cookie. Fails when the session could not be ended. */
export async function logOut(headers: Headers, reply: Headers): Promise<void> {
  // Better Auth's own `signOut` reports success even when deleting fails, so here it only clears the cookie.
  const current = await getAuth().api.getSession({ headers, query: { disableRefresh: true } });
  if (current) await endSession(current.session.token);
  const result = await getAuth().api.signOut({ headers, returnHeaders: true });
  copyCookies(result.headers, reply);
}

async function endSession(token: string): Promise<void> {
  await getDb().delete(sessions).where(eq(sessions.token, token));
}

/**
 * Emails a link if the account exists. Nothing before the reply depends on
 * whether it does; looking it up and sending happen afterwards.
 */
export async function requestPasswordReset(
  input: { email: string; returnTo: string | null },
  network: string,
  locale: Locale,
): Promise<void> {
  await rateLimit('reset-account', input.email, { max: 5, windowSec: HOUR });
  await limitNetwork(network);
  await requireEmailQuota();
  afterReply(async () => {
    try {
      const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, input.email));
      if (!user) return;
      await reserveEmails(user.id, [input.email], null);
      await requestLanguage.run(locale, () =>
        getAuth().api.requestPasswordReset({ body: { email: input.email, redirectTo: input.returnTo ?? undefined } }),
      );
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
  await endSessions(user.id, result.response.token);
  await clearLinks(user);
}

/**
 * Emails a link to the new address and a warning to the old one. Nothing
 * changes until the link is followed. Needs room for both emails, so that a
 * change can never be asked for without the warning.
 */
export async function requestEmailChange(
  user: SessionUser,
  input: { email: string; password: string; returnTo: string | null },
  network: string,
  locale: Locale,
): Promise<void> {
  const { email, password, returnTo } = input;
  if (email === user.email) badInput([{ path: 'email', code: 'unchanged' }]);
  const passwordHash = await requirePassword(user, password);
  // The answer reveals which addresses are taken, so it cannot be asked without end.
  await rateLimit('change-email', user.id, { max: 10, windowSec: HOUR });
  if (await isTaken(email)) throw new AppError('EMAIL_TAKEN');

  await reserveEmails(user.id, [user.email, email], network);
  const language = await emailLocale(user.id, locale);
  await sendChangeNotice(user.email, language);
  const token = await createChangeLink(user, email, passwordHash);
  await sendLink('change', email, '/confirm-email', { token, returnTo, locale: language });
}

/** Does nothing when the address is confirmed already. */
export async function resendConfirmation(
  user: SessionUser,
  returnTo: string | null,
  network: string,
  locale: Locale,
): Promise<void> {
  if (!user.emailConfirmed) await sendConfirmation(user, returnTo, network, locale);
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
  await requirePassword(user, password);
  await getDb().transaction(async (tx) => {
    await tx.delete(verifications).where(allLinksOf(user.id));
    await tx.delete(users).where(eq(users.id, user.id));
  });
  await logOut(headers, reply);
}

async function sendConfirmation(
  user: { id: string; email: string },
  returnTo: string | null,
  network: string,
  locale: Locale,
): Promise<void> {
  await reserveEmails(user.id, [user.email], network);
  const token = await createConfirmLink(user);
  const language = await emailLocale(user.id, locale);
  await sendLink('confirm', user.email, '/confirm-email', { token, returnTo, locale: language });
}

async function isTaken(email: string): Promise<boolean> {
  return (await getDb().$count(users, eq(users.email, email))) > 0;
}

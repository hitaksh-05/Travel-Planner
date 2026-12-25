import { eq, lte, sql } from 'drizzle-orm';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createTranslator } from 'next-intl';
import type { Locale } from '@/lib/domain/locale';
import { getDb } from '../db/client';
import { emailUsage, users } from '../db/schema';
import { env } from '../env';
import { AppError } from '../errors';
import { isAllowed, rateLimit } from '../rateLimit';
import { serverTexts } from '../texts';
import { getMailer } from './mailer';

/** Below the provider's own limit of about 500. */
const MAX_PER_DAY = 400;
const HOUR = 60 * 60;
const HOURLY = { max: 5, windowSec: HOUR };
/** Enough for a shared office or school, and far too little to use up everyone's emails. */
const PER_NETWORK = { max: 50, windowSec: 24 * HOUR };

/**
 * Invitations go to addresses that the sender chooses, so they have limits of
 * their own. They never use up what a password reset or a confirmation needs.
 */
const INVITES_PER_MAILBOX = { max: 2, windowSec: 24 * HOUR };
/** A quarter of the day. The window outlasts the day that its name is for. */
const INVITES_PER_DAY = { max: MAX_PER_DAY / 4, windowSec: 48 * HOUR };

const today = sql`(now() at time zone 'utc')::date`;

/**
 * Call before sending, and before storing or withdrawing any link. Throws
 * RATE_LIMITED after 5 emails an hour for one account or one mailbox, or 50 a
 * day from one network, and EMAIL_QUOTA when the site's 400 a day would be
 * passed. `network` is null when `limitNetwork` was called already. Not for
 * invitations.
 */
export async function reserveEmails(userId: string, recipients: string[], network: string | null): Promise<void> {
  for (const recipient of recipients) {
    await rateLimit('email-account', userId, HOURLY);
    await rateLimit('email-mailbox', mailbox(recipient), HOURLY);
    if (network !== null) await limitNetwork(network);
  }
  await countToday(recipients.length);
}

/**
 * The same for one invitation: 5 an hour for one account, 2 a day for one
 * mailbox, 50 a day from one network, and EMAIL_QUOTA when invitations have had
 * their share of the day.
 */
export async function reserveInviteEmail(userId: string, recipient: string, network: string): Promise<void> {
  await rateLimit('invite-network', network, PER_NETWORK);
  await rateLimit('invite-account', userId, HOURLY);
  await rateLimit('invite-mailbox', mailbox(recipient), INVITES_PER_MAILBOX);
  const day = new Date().toISOString().slice(0, 10);
  if (!(await isAllowed('invite-day', day, INVITES_PER_DAY))) throw new AppError('EMAIL_QUOTA');
  await countToday(1);
}

async function countToday(emails: number): Promise<void> {
  // One statement, so simultaneous requests cannot pass the limit together.
  const [counted] = await getDb()
    .insert(emailUsage)
    .values({ day: today as never, count: emails })
    .onConflictDoUpdate({
      target: emailUsage.day,
      set: { count: sql`${emailUsage.count} + ${emails}` },
      setWhere: lte(emailUsage.count, MAX_PER_DAY - emails),
    })
    .returning();
  if (!counted) throw new AppError('EMAIL_QUOTA');
}

export async function limitNetwork(network: string): Promise<void> {
  await rateLimit('email-network', network, PER_NETWORK);
}

/** Whether today's emails are used up. This says nothing about any account. */
export async function requireEmailQuota(): Promise<void> {
  const [row] = await getDb().select().from(emailUsage).where(sql`${emailUsage.day} = ${today}`);
  if (row && row.count >= MAX_PER_DAY) throw new AppError('EMAIL_QUOTA');
}

/** One name for spellings that usually reach the same person. Only for limits, never for sending. */
function mailbox(address: string): string {
  const [local, domain] = address.toLowerCase().split('@');
  const name = local.split('+')[0];
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return `${name}@${domain}`;
  return `${name.replaceAll('.', '')}@gmail.com`;
}

/*
 * Emails never repeat a person's name or another address, or strangers could be
 * sent any text through sign-up.
 */

/** The language of the request, for emails that code of a library asks for. */
export const requestLanguage = new AsyncLocalStorage<Locale>();

/** The language that the account has, else `otherwise`, which is that of the request. */
export async function emailLocale(userId: string, otherwise?: Locale): Promise<Locale> {
  const [row] = await getDb().select({ locale: users.locale }).from(users).where(eq(users.id, userId));
  return row?.locale ?? otherwise ?? requestLanguage.getStore() ?? 'en';
}

/**
 * Emails a link to a page of this site. The token goes after `#`, which browsers
 * keep to themselves, so that no log of requests can contain it.
 */
export async function sendLink(
  kind: 'confirm' | 'change' | 'reset' | 'invite',
  to: string,
  page: '/confirm-email' | '/reset-password' | '/join',
  { token, returnTo, locale }: { token: string; returnTo: string | null; locale: Locale },
): Promise<void> {
  const url = new URL(page, env().APP_URL);
  if (returnTo) url.searchParams.set('returnTo', returnTo);
  url.hash = new URLSearchParams({ token }).toString();

  const { subject, intro, action, note } = (await serverTexts(locale)).email[kind];
  await getMailer().send({
    to,
    subject,
    text: `${intro}\n\n${action}:\n${url.href}\n\n${note}`,
    html: `<p lang="${locale}">${intro}</p>\n<p><a href="${url.href.replaceAll('&', '&amp;')}">${action}</a></p>\n<p lang="${locale}">${note}</p>`,
  });
}

/** Warns the current address while a password reset can still cancel the change. */
export async function sendChangeNotice(to: string, locale: Locale): Promise<void> {
  const messages = await serverTexts(locale);
  const { subject, intro } = messages.email.changeNotice;
  const t = createTranslator({ locale, messages, namespace: 'email.changeNotice' });
  const note = t('note', { contact: env().CONTACT_EMAIL });
  await getMailer().send({ to, subject, text: `${intro}\n\n${note}`, html: `<p>${intro}</p>\n<p>${note}</p>` });
}

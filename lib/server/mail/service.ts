import { lt, sql } from 'drizzle-orm';
import en from '@/messages/en.json';
import { getDb } from '../db/client';
import { emailUsage } from '../db/schema';
import { env } from '../env';
import { AppError } from '../errors';
import { rateLimit } from '../rateLimit';
import { getMailer } from './mailer';

/** Below the provider's own limit of about 500. */
const MAX_PER_DAY = 400;
const ACCOUNT_LIMIT = { max: 5, windowSec: 60 * 60 };

/**
 * Emails a link to a page of this site. Throws RATE_LIMITED after 5 emails an
 * hour for one account and EMAIL_QUOTA after 400 a day in total. Emails never
 * repeat a person's name, or strangers could be sent any text through sign-up.
 */
export async function sendLink(
  kind: keyof typeof en.email,
  recipient: { userId: string; to: string },
  page: '/confirm-email' | '/reset-password',
  query: { token: string; returnTo: string | null },
): Promise<void> {
  await rateLimit('email-account', recipient.userId, ACCOUNT_LIMIT);
  await countEmail();

  const url = new URL(page, env().APP_URL);
  url.searchParams.set('token', query.token);
  if (query.returnTo) url.searchParams.set('returnTo', query.returnTo);

  const { subject, intro, action, note } = en.email[kind];
  await getMailer().send({
    to: recipient.to,
    subject,
    text: `${intro}\n\n${action}:\n${url.href}\n\n${note}`,
    html: `<p>${intro}</p>\n<p><a href="${url.href.replaceAll('&', '&amp;')}">${action}</a></p>\n<p>${note}</p>`,
  });
}

/** Whether today's emails are used up. This says nothing about any account. */
export async function requireEmailQuota(): Promise<void> {
  const [row] = await getDb().select().from(emailUsage).where(sql`${emailUsage.day} = ${today}`);
  if (row && row.count >= MAX_PER_DAY) throw new AppError('EMAIL_QUOTA');
}

const today = sql`(now() at time zone 'utc')::date`;

/** Counts one email in a single statement, so simultaneous requests cannot pass the limit together. */
async function countEmail(): Promise<void> {
  const [counted] = await getDb()
    .insert(emailUsage)
    .values({ day: today as never, count: 1 })
    .onConflictDoUpdate({
      target: emailUsage.day,
      set: { count: sql`${emailUsage.count} + 1` },
      setWhere: lt(emailUsage.count, MAX_PER_DAY),
    })
    .returning();
  if (!counted) throw new AppError('EMAIL_QUOTA');
}

import { eq } from 'drizzle-orm';
import { LOCALE_COOKIE, type Locale } from '@/lib/domain/locale';
import { getSessionUser } from './auth/session';
import { getDb } from './db/client';
import { users } from './db/schema';

const YEAR_SEC = 365 * 24 * 60 * 60;

/** Keeps the choice in a cookie, and for someone who is logged in on the account, for emails. */
export async function chooseLanguage(locale: Locale, headers: Headers, reply: Headers): Promise<void> {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  reply.append('Set-Cookie', `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${YEAR_SEC}; HttpOnly; SameSite=Lax${secure}`);
  const user = await getSessionUser(headers, reply);
  if (user) await getDb().update(users).set({ locale }).where(eq(users.id, user.id));
}

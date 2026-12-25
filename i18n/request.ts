import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { LOCALE_COOKIE, localeOf } from '@/lib/domain/locale';
import { loadTexts } from '@/lib/server/texts';
import { merged } from '@/lib/client/texts';

const FILES = ['common', 'account', 'budget', 'catalogue', 'explore', 'landing', 'profile', 'shared', 'trip', 'trips'] as const;

/** No address names the language: it is the chosen one, or the browser's. */
export default getRequestConfig(async () => {
  const locale = localeOf((await cookies()).get(LOCALE_COOKIE)?.value, (await headers()).get('accept-language'));
  // Server components have all of them; browsers only get what a page adds, see `components/texts`.
  const files = await Promise.all(FILES.map((file) => loadTexts(locale, file)));
  return { locale, messages: files.reduce<Record<string, unknown>>((all, texts) => merged(all, texts), {}), timeZone: 'UTC' };
});

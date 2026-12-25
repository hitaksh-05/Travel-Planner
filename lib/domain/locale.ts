/** English is the source. None is written from right to left. */
export const LOCALES = ['en', 'es', 'fr', 'hi'] as const;
export type Locale = (typeof LOCALES)[number];

/** Each in its own words, for the choice between them. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', es: 'Español', fr: 'Français', hi: 'हिन्दी' };

/** Set only when someone chooses a language. */
export const LOCALE_COOKIE = 'locale';

export const isLocale = (value: unknown): value is Locale => (LOCALES as readonly unknown[]).includes(value);

/** The chosen one, else the best that the browser asks for in `Accept-Language`, else English. */
export function localeOf(chosen: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(chosen)) return chosen;
  const wanted = (acceptLanguage ?? '').split(',').map((part) => {
    const [tag, ...parameters] = part.trim().split(';');
    const q = parameters.map((each) => each.trim()).find((each) => each.startsWith('q='));
    return { language: tag.split('-')[0].toLowerCase(), q: q ? Number(q.slice(2)) : 1 };
  });
  // Sorting keeps the order of equal ones.
  const best = wanted.filter(({ q }) => q > 0).sort((a, b) => b.q - a.q).find(({ language }) => isLocale(language));
  return (best?.language as Locale | undefined) ?? 'en';
}

export function requestLocale(headers: Headers): Locale {
  const chosen = headers
    .get('cookie')
    ?.split(';')
    .map((each) => each.trim().split('='))
    .find(([name]) => name === LOCALE_COOKIE)?.[1];
  return localeOf(chosen, headers.get('accept-language'));
}

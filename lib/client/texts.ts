import { createTranslator, type Messages, type NamespaceKeys, type NestedKeyOf } from 'next-intl';
import type { Locale } from '@/lib/domain/locale';
import { formatsFor, type Formats } from './format';

/*
 * The texts and language of the page, for code outside React that runs after
 * something happened in the browser. The server never reads it: there it would
 * be that of whoever was served last.
 */

type Branch = Record<string, unknown>;

/** The same as `crash` in `messages/en.json`, which a test checks. Only this much English is in every language's script. */
const english = {
  'eyebrow': 'Unexpected problem',
  'title': 'Something went off track',
  'text': 'This page could not be shown. Try again, or come back in a few minutes.',
  'reference': 'Reference: {ref}',
  'retry': 'Try again',
  'home': 'Back to the start'
};

export function merged(outer: Branch, added: Branch): Branch {
  const all = { ...outer };
  for (const [key, value] of Object.entries(added)) {
    const has = all[key];
    all[key] = typeof has === 'object' && typeof value === 'object' ? merged(has as Branch, value as Branch) : value;
  }
  return all;
}

let current: { locale: Locale; texts: Branch } = { locale: 'en', texts: {} };
const seen = new WeakSet<object>();

/** Called by the providers of texts, with what they pass on. */
export function remember(locale: Locale, texts: object): void {
  if (locale !== current.locale) current = { locale, texts: {} };
  else if (seen.has(texts)) return;
  seen.add(texts);
  current.texts = merged(current.texts, texts as Branch);
}

export function translator<Namespace extends NamespaceKeys<Messages, NestedKeyOf<Messages>>>(namespace: Namespace) {
  const { locale, texts } = current;
  return createTranslator({ locale, messages: texts as unknown as Messages, namespace });
}

/** For the page of last resort, which has nothing around it. */
export function crashTexts(): { locale: Locale; crash: typeof english } {
  const crash = (current.texts as { crash?: typeof english }).crash;
  return crash ? { locale: current.locale, crash } : { locale: 'en', crash: english };
}

export const formats = (): Formats => formatsFor(current.locale);

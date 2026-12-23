import { createTranslator } from 'next-intl';
import en from '@/messages/en.json';
import { ApiError } from './api';

const t = createTranslator({ locale: 'en', messages: en, namespace: 'errors' });

/** What went wrong, for the person using the site. Never shows the text of an unexpected error. */
export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return t('codes.INTERNAL');
  const { code, ref } = error;
  const { retryAfterSec, max } = (error.details ?? {}) as { retryAfterSec?: number; max?: number };
  if (code === 'RATE_LIMITED' && retryAfterSec) {
    const minutes = Math.ceil(retryAfterSec / 60);
    return minutes <= 60 ? t('waitMinutes', { count: minutes }) : t('waitHours', { count: Math.ceil(minutes / 60) });
  }
  if (code === 'LIMIT_REACHED' && max) return t('limit', { max });
  const known = t.has(`codes.${code}`) ? code : 'INTERNAL';
  const text = t(`codes.${known}`);
  return known === 'INTERNAL' && ref ? t('reference', { text, ref }) : text;
}

type Issue = keyof typeof en.errors.issues;
/** Fields whose problems need words of their own, for a code or for any (`*`). */
const FIELD_ISSUES: Record<string, Record<string, Issue>> = {
  password: { too_small: 'password_too_small', too_big: 'password_too_big' },
  newPassword: { too_small: 'password_too_small', too_big: 'password_too_big' },
  name: { too_small: 'required' },
  title: { too_small: 'required' },
  email: { invalid_format: 'email' },
  photoUrl: { '*': 'link' },
  coverUrl: { '*': 'link' },
  imageUrl: { '*': 'link' },
  key: { invalid_format: 'key', too_small: 'required' },
  countryCode: { invalid_format: 'country_code' },
  countryName: { too_small: 'required' },
  country: { too_small: 'required' },
  region: { too_small: 'required' },
  bestTime: { too_small: 'required' },
  cityKey: { '*': 'unknown' },
  nights: { too_big: 'too_long' },
};

/**
 * Text for each field that was refused, by the name the server knows it by, such
 * as `email` or `days.0.title`. Empty for errors that are not about a field.
 */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  if (error.code === 'EMAIL_TAKEN') return { email: errorText(error) };
  if (error.code === 'WRONG_PASSWORD') return { password: errorText(error), currentPassword: errorText(error) };
  const { issues = [] } = (error.details ?? {}) as { issues?: { path: string; code: string }[] };
  const texts: Record<string, string> = {};
  if (error.code !== 'BAD_INPUT') return texts;
  for (const { path, code } of issues) texts[path] ??= issueText(path, code);
  return texts;
}

/** For changes made without a form: the reason itself, not that something in a form is wrong. */
export const problemText = (error: unknown): string => Object.values(fieldErrors(error))[0] ?? errorText(error);

function issueText(path: string, code: string): string {
  // In a list, such as `days.0.title`, the last part is the field.
  const own = FIELD_ISSUES[path.slice(path.lastIndexOf('.') + 1)];
  const issue = own?.[code] ?? own?.['*'] ?? (Object.hasOwn(en.errors.issues, code) ? (code as Issue) : 'other');
  return t(`issues.${issue}`);
}

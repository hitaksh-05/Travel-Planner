'use client';

import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** The year is added in the browser. Pages made while building would keep an old one. */
export function Copyright() {
  const t = useTranslations('site');
  const year = useSyncExternalStore(never, () => String(new Date().getFullYear()), () => '');
  return t('copyright', { year });
}

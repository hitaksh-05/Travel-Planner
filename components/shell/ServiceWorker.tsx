'use client';

import { useLocale } from 'next-intl';
import { useEffect } from 'react';

/** Registers `public/sw.js`. Without support for it, the site works as before. */
export function ServiceWorker() {
  const locale = useLocale();
  useEffect(() => {
    // While developing, files change under the same name.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const query = new URLSearchParams({ v: process.env.NEXT_PUBLIC_BUILD ?? '', lang: locale });
    // Refused in some private windows. Nothing depends on it.
    navigator.serviceWorker.register(`/sw.js?${query}`).catch(() => {});
  }, [locale]);
  return null;
}

'use client';

import { useLocale } from 'next-intl';
import { useEffect } from 'react';

/** Registers `public/sw.js`. Without support for it, the site works as before. */
export function ServiceWorker() {
  const locale = useLocale();
  useEffect(() => {
    // While developing, files change under the same name.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    // Refused in some private windows. Nothing depends on it.
    serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(process.env.NEXT_PUBLIC_BUILD ?? '')}`)
      .then(() => serviceWorker.ready)
      // One that is still waiting will need the language too.
      .then(({ active, waiting }) => [active, waiting].forEach((worker) => worker?.postMessage({ lang: locale })))
      .catch(() => {});
  }, [locale]);
  return null;
}

'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';

/** Chrome's offer to install, which other browsers do not have. */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallOffer | null) => {
  offer = next;
  listeners.forEach((listener) => listener());
};

// It can come before anything is drawn, so this listens as soon as the code is there.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Instead of the browser's own banner.
    event.preventDefault();
    set(event as InstallOffer);
  });
  window.addEventListener('appinstalled', () => set(null));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Safari on iPhones and iPads installs only through its menu, and not from an installed app. */
const isIosBrowser = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !('standalone' in navigator && navigator.standalone);

/** A quiet line in the footer. Nothing where the app cannot be installed, or is installed. */
export function InstallHint() {
  const t = useTranslations('install');
  const current = useSyncExternalStore(subscribe, () => offer, () => null);
  const ios = useSyncExternalStore(subscribe, isIosBrowser, () => false);
  const [used, setUsed] = useState<InstallOffer | null>(null);
  if (current && current !== used) {
    return (
      <button
        type="button"
        className="inline-flex items-center gap-2 min-h-11 px-2 text-sm underline cursor-pointer"
        onClick={() => {
          // Each offer can be used once.
          setUsed(current);
          void current.prompt();
        }}
      >
        <Download className="w-4 h-4" aria-hidden />
        {t('button')}
      </button>
    );
  }
  return ios ? <p className="text-xs text-center max-w-xs">{t('ios')}</p> : null;
}

'use client';

import { WifiOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { readSaved, saveTrip } from '@/lib/client/offline';
import { useOnline } from '@/lib/client/useOnline';
import type { TripView } from '@/lib/domain/types';
import { useOutline } from './useOutline';

/**
 * Keeps a copy of the open trip on the device, and around its parts: without a
 * connection it says so and switches off everything that would change the trip.
 */
export function Offline({ trip, userId, children }: { trip: TripView; userId: string; children: ReactNode }) {
  const t = useTranslations('trip.offline');
  const locale = useLocale();
  const online = useOnline();
  const outline = useOutline(trip);

  useEffect(() => {
    // Without a service worker the copy could never be read, so none is kept.
    if ('serviceWorker' in navigator) saveTrip(userId, outline());
    // `outline` is new on every render, and only the trip changes what it gives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, userId]);

  const savedAt = online ? undefined : readSaved().trips.find(({ id }) => id === trip.id)?.savedAt;
  return (
    <>
      {!online && (
        <p role="status" className="flex gap-2 rounded-xl px-4 py-3 text-sm font-semibold bg-[var(--sand-light)] text-[var(--deep-forest)]">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
          <span>
            {t('banner')}
            {savedAt && ` ${t('saved', { when: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(savedAt) })}`}
          </span>
        </p>
      )}
      <fieldset disabled={!online} className="min-w-0 space-y-10">
        {children}
      </fieldset>
    </>
  );
}

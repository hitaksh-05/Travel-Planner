'use client';

import { Bookmark, BookmarkCheck, Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useToggleSaved } from '@/lib/client/queries';

/**
 * Saves or removes a city or ready-made trip. Its place must be `relative`; it takes
 * the top right corner. `heart` is a white disc with a heart, for photo cards.
 */
export function SaveButton({ kind, itemKey, name, heart = false }: { kind: 'city' | 'itinerary'; itemKey: string; name: string; heart?: boolean }) {
  const t = useTranslations('hearts');
  const { isSaved, toggle } = useToggleSaved(kind);
  const saved = isSaved(itemKey);
  const Icon = heart ? Heart : saved ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      // The name stays the same; that it is pressed says the rest.
      aria-label={t('save', { name })}
      aria-pressed={saved}
      onClick={() => toggle(itemKey)}
      className={heart ? 'heart-button' : 'on-dark absolute top-3 right-3 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer bg-[rgba(36,24,34,0.78)] hover:bg-[var(--night)]'}
      style={heart ? undefined : { color: saved ? 'var(--sun-soft)' : 'var(--paper)' }}
    >
      <Icon className="w-5 h-5" aria-hidden />
    </button>
  );
}

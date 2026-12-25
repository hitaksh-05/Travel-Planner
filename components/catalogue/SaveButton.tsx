'use client';

import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useToggleSaved } from '@/lib/client/queries';

/** Saves or removes a city or ready-made trip. Its place must be `relative`; it takes the top right corner. */
export function SaveButton({ kind, itemKey, name }: { kind: 'city' | 'itinerary'; itemKey: string; name: string }) {
  const t = useTranslations('hearts');
  const { isSaved, toggle } = useToggleSaved(kind);
  const saved = isSaved(itemKey);
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      // The name stays the same; that it is pressed says the rest.
      aria-label={t('save', { name })}
      aria-pressed={saved}
      onClick={() => toggle(itemKey)}
      className="on-dark absolute top-3 right-3 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer bg-[rgba(16,38,31,0.78)] hover:bg-[var(--deep-forest)]"
      style={{ color: saved ? 'var(--terracotta-on-dark)' : 'var(--warm-ivory)' }}
    >
      <Icon className="w-5 h-5" aria-hidden />
    </button>
  );
}

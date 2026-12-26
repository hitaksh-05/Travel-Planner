'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/Button';
import { CARD } from '@/components/ui/Page';
import { useFormats } from '@/lib/client/useFormats';
import type { ItinerarySummary } from '@/lib/domain/types';
import { Cover } from './Cover';
import { placeOf } from './options';
import { SaveButton } from './SaveButton';

export function ItineraryCard({ itinerary, heading: Heading }: { itinerary: ItinerarySummary; heading: 'h2' | 'h3' }) {
  const { formatRupees } = useFormats();
  const t = useTranslations('itineraries');
  const common = useTranslations('common');
  const { key, title, dayCount } = itinerary;
  return (
    <article className={`${CARD} relative flex flex-col`} data-tilt>
      <Cover src={itinerary.coverUrl} city={itinerary.cities[0]?.key}>
        <div className="absolute bottom-4 inset-x-4">
          <p className="text-xs text-[var(--blush)]">
            {placeOf(itinerary)}
          </p>
          <Heading className="font-display text-2xl font-bold break-words text-[var(--paper)]">{title}</Heading>
        </div>
      </Cover>
      <SaveButton kind="itinerary" itemKey={key} name={title} />
      <div className="p-5 flex-1 flex flex-col gap-4">
        <p className="text-xs text-[var(--text-muted)]">
          {[
            common('days', { count: dayCount }),
            common('nights', { count: dayCount - 1 }),
            ...itinerary.travelStyles.slice(0, 2),
          ].join(' · ')}
        </p>
        <p className="text-sm line-clamp-2 text-[var(--text-secondary)]">{itinerary.description}</p>
        <p className="text-sm font-semibold text-[var(--night)]">
          {t('guidePrice', { amount: formatRupees(itinerary.guidePriceInr) })}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          {itinerary.cities.map(({ name }) => name).join(' → ')} · {common('activities', { count: itinerary.activityCount })} ·{' '}
          {itinerary.bestTime}
        </p>
        <Link href={`/itineraries/${encodeURIComponent(key)}`} aria-label={t('viewOf', { title })} className={buttonClass('dark', 'mt-auto')}>
          {t('view')}
        </Link>
      </div>
    </article>
  );
}

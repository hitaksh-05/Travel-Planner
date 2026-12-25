'use client';

import { ArrowRight, Calendar, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Cover } from '@/components/catalogue/Cover';
import { coverOf } from '@/components/catalogue/coverOf';
import { PhotoCredit } from '@/components/catalogue/PhotoCredit';
import { UnpricedNote } from '@/components/trip/UnpricedNote';
import { buttonClass } from '@/components/ui/Button';
import { CARD } from '@/components/ui/Page';
import { useFormats } from '@/lib/client/useFormats';
import type { DateStr } from '@/lib/domain/dates';
import { timingOf } from '@/lib/domain/timing';
import type { TripSummary } from '@/lib/domain/types';
import { DeleteTrip } from './DeleteTrip';

const SHOWN_CITIES = 4;

export function TripCard({ trip, today, heading: Heading }: { trip: TripSummary; today: DateStr; heading: 'h2' | 'h3' }) {
  const { formatDate } = useFormats();
  const t = useTranslations('trips.card');
  const [deleting, setDeleting] = useState(false);
  const { title, cities } = trip;
  const timing = timingOf(trip, today);
  const cover = coverOf(trip.coverUrl, cities);
  const badge = 'px-2.5 py-1 rounded-full text-xs font-semibold text-[var(--warm-ivory)] border border-[rgba(245,241,232,0.2)]';
  return (
    <article className={`${CARD} min-w-0 flex flex-col transition-shadow hover:shadow-xl`}>
      <Cover src={cover.imageUrl} className="h-52">
        <p className="absolute top-3 left-3 flex gap-2">
          <span className={`${badge} ${timing === 'ongoing' ? 'bg-[var(--terracotta)]' : 'bg-[var(--deep-forest)]'}`}>
            {t(`timing.${timing}`)}
          </span>
          {trip.isPublic && <span className={`${badge} bg-[var(--deep-forest)]`}>{t('shared')}</span>}
        </p>
        <div className="absolute bottom-4 inset-x-4">
          <Heading dir="auto" className="font-display text-2xl font-bold leading-tight line-clamp-2 break-words text-[var(--warm-ivory)]">
            {title}
          </Heading>
          <p className="flex items-center gap-1.5 mt-1 text-xs text-[var(--soft-sand)]">
            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden />
            {t('dates', { start: formatDate(trip.startDate, 'date'), end: formatDate(trip.endDate, 'date') })}
          </p>
          <PhotoCredit of={cover} className="mt-1 text-[var(--soft-sand)]" />
        </div>
      </Cover>
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        {cities.length === 0 ? (
          <p className="text-xs italic text-[var(--text-muted)]">{t('noCities')}</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {cities.slice(0, SHOWN_CITIES).map(({ name }, i) => (
              <li key={i} className="px-2.5 py-1 rounded-full font-medium bg-[var(--sand-light)] text-[var(--text-secondary)]">
                {name}
              </li>
            ))}
            {cities.length > SHOWN_CITIES && (
              <li className="px-2.5 py-1 text-[var(--text-muted)]">{t('more', { count: cities.length - SHOWN_CITIES })}</li>
            )}
          </ul>
        )}
        <Total trip={trip} />
        <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
          {trip.role === 'owner' && (
            <button
              type="button"
              className="icon-button text-[var(--text-muted)]"
              aria-label={t('delete', { title })}
              onClick={() => setDeleting(true)}
            >
              <Trash2 className="w-4 h-4" aria-hidden />
            </button>
          )}
          <Link href={`/trips/${trip.id}`} aria-label={t('openTrip', { title })} className={buttonClass('dark', 'ml-auto')}>
            {t('open')} <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        </div>
      </div>
      {deleting && <DeleteTrip trip={trip} onClose={() => setDeleting(false)} />}
    </article>
  );
}

/** What the trip may cost, with the target beside it if there is one. */
function Total({ trip: { totalMinor, targetMinor, currency, unpricedActivities } }: { trip: TripSummary }) {
  const { formatMoney } = useFormats();
  const t = useTranslations('trips.card');
  const total = formatMoney(totalMinor, currency);
  const over = targetMinor === null ? 0 : totalMinor - targetMinor;
  return (
    <div className="space-y-1.5 text-xs">
      <p className="flex flex-wrap justify-between gap-x-3">
        <span className="text-[var(--text-muted)]">{t('total')}</span>
        <span className="font-semibold text-[var(--deep-forest)]">
          {targetMinor === null ? total : t('ofTarget', { total, target: formatMoney(targetMinor, currency) })}
        </span>
      </p>
      {targetMinor !== null && (
        <div aria-hidden className="h-1.5 rounded-full overflow-hidden bg-[var(--sand-light)]">
          <div
            className="h-full rounded-full"
            style={{
              width: `${over >= 0 ? (totalMinor > 0 ? 100 : 0) : (totalMinor / targetMinor) * 100}%`,
              background: over > 0 ? 'var(--terracotta)' : 'var(--deep-forest)',
            }}
          />
        </div>
      )}
      {over > 0 && (
        <p className="font-semibold text-[var(--terracotta)]">{t('over', { amount: formatMoney(over, currency) })}</p>
      )}
      <div className="text-[var(--text-muted)]">
        <UnpricedNote count={unpricedActivities} />
      </div>
    </div>
  );
}

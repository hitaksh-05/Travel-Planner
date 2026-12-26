import { Calendar, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Cover } from '@/components/catalogue/Cover';
import { CloudBank } from '@/components/landing/Painting';
import { coverOf } from '@/components/catalogue/coverOf';
import { PhotoCredit } from '@/components/catalogue/PhotoCredit';
import { useFormats } from '@/lib/client/useFormats';
import { useToday } from '@/lib/client/useToday';
import { nightsBetween } from '@/lib/domain/dates';
import { timingOf } from '@/lib/domain/timing';
import type { TripView } from '@/lib/domain/types';

/** The top of the page, the same on every tab. */
export function Header({ trip }: { trip: TripView }) {
  const { formatDate } = useFormats();
  const t = useTranslations('trips.card');
  const common = useTranslations('common');
  const today = useToday();
  const { startDate, endDate } = trip;
  const cover = coverOf(trip.coverUrl, trip.stops.map(({ city }) => city));
  return (
    <Cover src={cover.imageUrl} city={trip.stops[0]?.city.key} className="trip-head min-h-[300px] flex items-end">
      <CloudBank seed={3} className="sky-clouds" />
      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 space-y-3">
        {today && (
          <p className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[var(--rust)] text-[var(--paper)]">
            {t(`timing.${timingOf(trip, today)}`)}
          </p>
        )}
        <h1 dir="auto" className="sky-title">
          {trip.title}
        </h1>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--blush)]">
          <span className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 shrink-0" aria-hidden />
            {t('dates', { start: formatDate(startDate, 'date'), end: formatDate(endDate, 'date') })} ·{' '}
            {common('nights', { count: nightsBetween(startDate, endDate) })}
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4 shrink-0" aria-hidden />
            {common('travellers', { count: trip.travellers })}
          </span>
        </p>
        <PhotoCredit of={cover} className="text-[var(--blush)]" />
      </div>
    </Cover>
  );
}

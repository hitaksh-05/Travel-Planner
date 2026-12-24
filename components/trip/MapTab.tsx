import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { formatDate } from '@/lib/client/format';
import { LegLine } from './LegLine';
import { StillToPlan } from './StillToPlan';
import { tabPage } from './tabPage';
import { TripMap } from './TripMap';
import type { TabProps } from './TripPage';

/** The route on a map, and as a list for those who cannot see or load it. */
export function MapTab({ trip }: TabProps) {
  const t = useTranslations('trip');
  if (trip.stops.length === 0) {
    return (
      <EmptyState title={t('map.none')}>
        <Link href={tabPage(trip.id, 'destinations')} className={buttonClass('primary')}>
          {t('pick.addCities')}
        </Link>
      </EmptyState>
    );
  }
  return (
    <Panel title={t('map.title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('map.text')}</p>
      <TripMap stops={trip.stops} />
      <ol className="flex flex-wrap gap-2 text-sm">
        {trip.stops.map(({ id, city, arrival, departure }, i) => (
          <li key={id} className="px-4 py-2 rounded-xl bg-[var(--ivory-dim)]">
            <span className="font-semibold text-[var(--deep-forest)]">{t('map.stop', { numbers: String(i + 1), city: city.name })}</span>{' '}
            <span className="text-xs text-[var(--text-secondary)]">
              {formatDate(arrival, 'short')} – {formatDate(departure, 'short')}
            </span>
            {i > 0 && <LegLine trip={trip} toStopId={id} />}
          </li>
        ))}
      </ol>
      <StillToPlan nights={trip.unplannedNights} />
    </Panel>
  );
}

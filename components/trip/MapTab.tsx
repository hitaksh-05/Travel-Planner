import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PlacesCredit } from '@/components/catalogue/PlacesNote';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import { LegLine } from './LegLine';
import { StillToPlan } from './StillToPlan';
import { tabPage } from './tabPage';
import { spotsOf, TripMap } from './TripMap';
import type { StopView } from '@/lib/domain/types';
import type { TabProps } from './TripPage';

/** The route on a map, and as a list for those who cannot see or load it. */
export function MapTab({ trip }: TabProps) {
  const { formatDate } = useFormats();
  const t = useTranslations('trip');
  if (trip.stops.length === 0) {
    return (
      <EmptyState title={t('map.none')}>
        {canEdit(trip) && (
          <Link href={tabPage(trip.id, 'destinations')} className={buttonClass('primary')}>
            {t('pick.addCities')}
          </Link>
        )}
      </EmptyState>
    );
  }
  return (
    <Panel title={t('map.title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('map.text')}</p>
      <TripMap stops={trip.stops} />
      <ol className="flex flex-wrap gap-2 text-sm">
        {trip.stops.map((stop, i) => {
          const { id, city, arrival, departure } = stop;
          return (
            <li key={id} className="px-4 py-2 rounded-xl bg-[var(--ivory-dim)]">
              <span className="font-semibold text-[var(--deep-forest)]">{t('map.stop', { numbers: String(i + 1), city: city.name })}</span>{' '}
              <span className="text-xs text-[var(--text-secondary)]">
                {formatDate(arrival, 'short')} – {formatDate(departure, 'short')}
              </span>
              <Places of={stop} />
              {i > 0 && <LegLine trip={trip} toStopId={id} />}
            </li>
          );
        })}
      </ol>
      <PlacesCredit of={trip.stops.flatMap(({ activities }) => activities)} />
      <StillToPlan nights={trip.unplannedNights} />
    </Panel>
  );
}

/** The planned places that are on the map as dots. */
function Places({ of }: { of: StopView }) {
  const t = useTranslations('trip.map');
  const names = spotsOf(of).map(({ name }) => name);
  return names.length > 0 && <p className="text-xs break-words text-[var(--text-secondary)]">{t('places', { names: names.join(', ') })}</p>;
}

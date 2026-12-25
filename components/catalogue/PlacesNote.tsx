import { useTranslations } from 'next-intl';
import type { useCityPlaces } from '@/lib/client/queries';
import type { Activity } from '@/lib/domain/types';
import { needCredit, PLACES_LINKS } from './placesLinks';

/** How it went to look for places in a city, if there is something to say. */
export function PlacesNote({ status }: { status: ReturnType<typeof useCityPlaces>['status'] }) {
  const t = useTranslations('places');
  if (status === 'ready' || status === 'stale') return null;
  return (
    <p role="status" className="field-hint">
      {t(status ?? 'visitor')}
    </p>
  );
}

/** Has to be with everything that shows places from Geoapify. `hours` is for lists with opening hours. */
export function PlacesCredit({ of, hours = false }: { of: Pick<Activity, 'source'>[]; hours?: boolean }) {
  const t = useTranslations('places');
  if (!needCredit(of)) return null;
  return (
    <p className="text-xs text-[var(--text-muted)]">
      {t.rich('credit', PLACES_LINKS)} {hours && t('hoursNote')}
    </p>
  );
}

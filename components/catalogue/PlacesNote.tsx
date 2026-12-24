import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { useCityPlaces } from '@/lib/client/queries';
import type { Activity } from '@/lib/domain/types';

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

/** Has to be with every list that has places from Geoapify, whose data is from OpenStreetMap. */
export function PlacesCredit({ of }: { of: Pick<Activity, 'source'>[] }) {
  const t = useTranslations('places');
  if (!of.some(({ source }) => source === 'geoapify')) return null;
  const link = (href: string) =>
    function CreditLink(text: ReactNode) {
      return (
        <a href={href} target="_blank" rel="noopener" className="underline">
          {text}
        </a>
      );
    };
  return (
    <p className="text-xs text-[var(--text-muted)]">
      {t.rich('credit', { geoapify: link('https://www.geoapify.com/'), osm: link('https://www.openstreetmap.org/copyright') })}
    </p>
  );
}

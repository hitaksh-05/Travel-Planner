'use client';

import { useTranslations } from 'next-intl';
import { WhenLoaded } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { useAdminOverview } from './useAdmin';

const COUNTS = [
  'users',
  'confirmedUsers',
  'admins',
  'trips',
  'sharedTrips',
  'savedCities',
  'savedItineraries',
  'cities',
  'itineraries',
] as const;

export function Overview() {
  const t = useTranslations('admin.overview');
  const overview = useAdminOverview();
  return (
    <Panel title={t('title')}>
      <WhenLoaded of={overview}>
        {(counts) => (
          <dl className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {COUNTS.map((name) => (
              <div key={name} className="rounded-2xl p-4 sm:p-5 min-w-0 bg-[var(--ivory-dim)]">
                <dt className="text-xs text-[var(--text-secondary)]">{t(name)}</dt>
                <dd className="font-display text-2xl font-bold mt-1 text-[var(--deep-forest)]">{counts[name]}</dd>
              </div>
            ))}
          </dl>
        )}
      </WhenLoaded>
      <p className="text-xs text-[var(--text-muted)]">{t('note')}</p>
    </Panel>
  );
}

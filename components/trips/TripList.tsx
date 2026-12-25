'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, Loading, WhenLoaded } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { Page, PageTitle } from '@/components/ui/Page';
import { useTrips } from '@/lib/client/queries';
import { useFilters } from '@/lib/client/useFilters';
import { useToday } from '@/lib/client/useToday';
import type { DateStr } from '@/lib/domain/dates';
import { byRelevance, timingOf } from '@/lib/domain/timing';
import type { TripSummary } from '@/lib/domain/types';
import { TripCard } from './TripCard';

const TABS = ['all', 'upcoming', 'past'] as const;
type Tab = (typeof TABS)[number];

export function TripList() {
  const t = useTranslations('trips');
  const [{ q, show }, change] = useFilters<{ q: string; show: string }>({ q: '', show: 'all' });
  const tab = TABS.find((name) => name === show) ?? 'all';
  const trips = useTrips(q);
  const today = useToday();
  return (
    <Page>
      <PageTitle city="rome" eyebrow={t('eyebrow')} title={t('title')}>
        <Link href="/trips/new" className={buttonClass('primary')}>
          <Plus className="w-4 h-4" aria-hidden />
          {t('create')}
        </Link>
      </PageTitle>
      <div className="panel flex flex-col sm:flex-row sm:items-end gap-4">
        <div role="group" aria-label={t('show')} className="flex p-1 rounded-xl bg-[var(--peach-dim)]">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === tab}
              onClick={() => change({ show: name })}
              className="flex-1 min-h-11 px-4 rounded-lg text-xs font-semibold cursor-pointer text-[var(--text-secondary)] aria-pressed:bg-[var(--night)] aria-pressed:text-[var(--paper)]"
            >
              {t(`tabs.${name}`)}
            </button>
          ))}
        </div>
        <div className="flex-1 sm:max-w-sm">
          <TextField
            label={t('search')}
            type="search"
            value={q}
            maxLength={100}
            onChange={(event) => change({ q: event.target.value })}
            placeholder={t('searchExample')}
          />
        </div>
      </div>
      {today === null ? (
        <Loading />
      ) : (
        <WhenLoaded of={trips}>{(data) => <Results trips={data} tab={tab} q={q.trim()} today={today} updating={trips.updating} />}</WhenLoaded>
      )}
    </Page>
  );
}

interface ResultsProps {
  trips: TripSummary[];
  tab: Tab;
  q: string;
  today: DateStr;
  updating: boolean;
}

function Results({ trips, tab, q, today, updating }: ResultsProps) {
  const t = useTranslations();
  const shown = byRelevance(trips, today).filter(
    (trip) => tab === 'all' || (timingOf(trip, today) === 'past') === (tab === 'past'),
  );
  return (
    <div className="space-y-6">
      <p role="status" className="text-sm text-[var(--text-muted)]">
        {updating ? t('common.updating') : t('trips.found', { count: shown.length })}
      </p>
      {shown.length === 0 && !updating && <Nothing tab={tab} q={q} />}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {shown.map((trip) => (
          <TripCard key={trip.id} trip={trip} today={today} heading="h2" />
        ))}
      </div>
    </div>
  );
}

function Nothing({ tab, q }: Pick<ResultsProps, 'tab' | 'q'>) {
  const t = useTranslations('trips');
  if (q) {
    return (
      <EmptyState title={t('noMatch', { q })}>
        <p>{t('noMatchText')}</p>
      </EmptyState>
    );
  }
  if (tab === 'past') return <EmptyState title={t('nonePast')} />;
  return (
    <EmptyState title={tab === 'upcoming' ? t('noneUpcoming') : t('none')}>
      <p>{t('noneText')}</p>
      <Link href="/trips/new" className={buttonClass('primary')}>
        <Plus className="w-4 h-4" aria-hidden /> {tab === 'upcoming' ? t('create') : t('createFirst')}
      </Link>
    </EmptyState>
  );
}

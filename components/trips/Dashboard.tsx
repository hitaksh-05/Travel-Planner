'use client';

import { ArrowRight, Compass, Plus, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CityTile } from '@/components/catalogue/CityTile';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, Loading, WhenLoaded } from '@/components/ui/Feedback';
import { MORE_LINK, Page, PageTitle, SectionTitle } from '@/components/ui/Page';
import { useFormats } from '@/lib/client/useFormats';
import { useCities, useMe, useToggleSaved, useTrips } from '@/lib/client/queries';
import { useToday } from '@/lib/client/useToday';
import type { DateStr } from '@/lib/domain/dates';
import { byRelevance, timingOf } from '@/lib/domain/timing';
import type { TripSummary } from '@/lib/domain/types';
import { UnpricedNote } from '@/components/trip/UnpricedNote';
import { TripCard } from './TripCard';

export function Dashboard() {
  const t = useTranslations('dashboard');
  const { me } = useMe();
  const trips = useTrips();
  const today = useToday();
  return (
    <Page>
      <PageTitle eyebrow={t('welcome')} title={me ? <bdi>{me.name.split(/\s/)[0]}</bdi> : t('title')}>
        <Link href="/trips/new" className={buttonClass('primary')}>
          <Plus className="w-4 h-4" aria-hidden />
          {t('newTrip')}
        </Link>
      </PageTitle>
      {today === null ? (
        <Loading />
      ) : (
        <WhenLoaded of={trips}>{(data) => <Trips trips={byRelevance(data, today)} today={today} />}</WhenLoaded>
      )}
      <Recommended />
    </Page>
  );
}

function Trips({ trips, today }: { trips: TripSummary[]; today: DateStr }) {
  const t = useTranslations('dashboard');
  // They are sorted, so it is the first unless all are past.
  const next = trips.find((trip) => timingOf(trip, today) !== 'past');
  return (
    <div className="space-y-12">
      <Stats trips={trips} />
      <section className="space-y-6">
        <SectionTitle title={t('trips')}>
          <Link href="/trips" className={MORE_LINK}>
            {t('allTrips')} <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </SectionTitle>
        {trips.length === 0 ? (
          <EmptyState title={t('noTrips')}>
            <p>{t('noTripsText')}</p>
          </EmptyState>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trips.slice(0, 6).map((trip) => (
              <TripCard key={trip.id} trip={trip} today={today} heading="h3" />
            ))}
          </div>
        )}
      </section>
      <div className="grid lg:grid-cols-3 gap-5">
        <Next trip={next} />
        <Budget trip={next} />
      </div>
    </div>
  );
}

function Stats({ trips }: { trips: TripSummary[] }) {
  const { formatMoney } = useFormats();
  const t = useTranslations('dashboard.stats');
  const { keys } = useToggleSaved('city');
  const cities = new Set(trips.flatMap((trip) => trip.cities.map(({ key }) => key)));
  const totals = new Map<string, number>();
  for (const { currency, totalMinor } of trips) totals.set(currency, (totals.get(currency) ?? 0) + totalMinor);
  const amounts = [...totals].map(([currency, total]) => formatMoney(total, currency));
  const stats = [
    { label: t('trips'), values: [trips.length] },
    { label: t('cities'), values: [cities.size] },
    // Amounts in different currencies cannot be added up.
    {
      label: t('total'),
      values: amounts.length > 0 ? amounts : ['–'],
      unpriced: trips.reduce((sum, { unpricedActivities }) => sum + unpricedActivities, 0),
    },
    { label: t('saved'), values: [keys.length] },
  ];
  return (
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {stats.map(({ label, values, unpriced = 0 }) => (
        <div key={label} className="panel !p-4 sm:!p-6 min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wider mb-3 text-[var(--text-muted)]">{label}</dt>
          {values.map((value) => (
            <dd key={value} className="font-display text-xl sm:text-3xl font-bold break-words text-[var(--deep-forest)]">
              {value}
            </dd>
          ))}
          {unpriced > 0 && (
            <dd className="mt-1 text-xs text-[var(--text-muted)]">
              <UnpricedNote count={unpriced} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

function Next({ trip }: { trip: TripSummary | undefined }) {
  const { formatDate } = useFormats();
  const t = useTranslations('dashboard');
  const dates = trip && [trip.startDate, trip.endDate].map((date) => formatDate(date, 'date')).join(' – ');
  return (
    <section
      aria-label={t('next')}
      className="on-dark min-w-0 lg:col-span-2 rounded-3xl p-7 bg-[var(--deep-forest)] text-[var(--warm-ivory)]"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">{t('next')}</p>
          <h2 dir="auto" className="font-display text-3xl font-bold mt-2 break-words">
            {trip ? trip.title : t('nextNone')}
          </h2>
          <p className="text-sm mt-2 text-[#CFC2A8]">{dates ?? t('nextNoneText')}</p>
        </div>
        <Compass className="w-8 h-8 shrink-0 text-[var(--terracotta-light)]" aria-hidden />
      </div>
      <Link href={trip ? `/trips/${trip.id}` : '/trips/new'} className={buttonClass('primary', 'mt-6')}>
        {trip ? t('open') : t('start')} <ArrowRight className="w-4 h-4" aria-hidden />
      </Link>
    </section>
  );
}

function Budget({ trip }: { trip: TripSummary | undefined }) {
  const { formatMoney } = useFormats();
  const t = useTranslations('dashboard');
  const money = (minor: number) => formatMoney(minor, trip!.currency);
  return (
    <section aria-labelledby="next-budget" className="panel !rounded-3xl !p-7">
      <WalletCards className="w-6 h-6 mb-4 text-[var(--terracotta)]" aria-hidden />
      <h2 id="next-budget" className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
        {t('budget')}
      </h2>
      {trip ? (
        <>
          <p className="font-display text-3xl font-bold mt-2 break-words text-[var(--deep-forest)]">{money(trip.totalMinor)}</p>
          <p className="text-sm mt-2 text-[var(--text-muted)]">
            {trip.targetMinor === null ? t('noTarget') : t('ofTarget', { target: money(trip.targetMinor) })} {t('travel')}
          </p>
          <div className="text-sm mt-2 text-[var(--text-muted)]">
            <UnpricedNote count={trip.unpricedActivities} />
          </div>
        </>
      ) : (
        <p className="text-sm mt-2 text-[var(--text-muted)]">{t('budgetNone')}</p>
      )}
    </section>
  );
}

function Recommended() {
  const t = useTranslations('dashboard');
  const cities = useCities();
  return (
    <section className="space-y-6">
      <SectionTitle title={t('recommended')}>
        <Link href="/explore" className={MORE_LINK}>
          {t('explore')} <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </SectionTitle>
      <WhenLoaded of={cities}>
        {(data) => (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.slice(0, 4).map((city) => (
              <CityTile key={city.key} city={city} />
            ))}
          </div>
        )}
      </WhenLoaded>
    </section>
  );
}

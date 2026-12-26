'use client';

import { ArrowLeft, Check, Clock, MapPin, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MakeYours } from '@/components/trips/MakeYours';
import { NotFoundPage } from '@/components/shell/NotFoundPage';
import { LoadError, Loading } from '@/components/ui/Feedback';
import { MORE_LINK, Page, PageTitle } from '@/components/ui/Page';
import { ApiError } from '@/lib/client/api';
import { useFormats } from '@/lib/client/useFormats';
import { useItinerary } from '@/lib/client/queries';
import type { ItineraryDay, ItineraryDetail } from '@/lib/domain/types';
import { Cover } from './Cover';
import { placeOf } from './options';
import { SaveButton } from './SaveButton';

/** One ready-made trip, day by day. */
export function ItineraryPage({ itineraryKey }: { itineraryKey: string }) {
  const t = useTranslations('itineraries');
  const { data, error, retry } = useItinerary(itineraryKey);
  if (error instanceof ApiError && error.code === 'NOT_FOUND') return <NotFoundPage />;
  return (
    <Page>
      <Link href="/itineraries" className={MORE_LINK}>
        <ArrowLeft className="w-4 h-4" aria-hidden /> {t('detail.back')}
      </Link>
      {data ? (
        <Detail itinerary={data} />
      ) : (
        <>
          <PageTitle title={t('pageTitle')} />
          {error ? <LoadError error={error} retry={retry} /> : <Loading />}
        </>
      )}
    </Page>
  );
}

function Detail({ itinerary }: { itinerary: ItineraryDetail }) {
  const t = useTranslations('itineraries.detail');
  const { key, cities, days } = itinerary;
  return (
    <>
      <Hero itinerary={itinerary} />
      <div className="grid lg:grid-cols-[1fr_320px] lg:grid-rows-[auto_1fr] gap-x-8 gap-y-5 max-lg:gap-y-8 items-start">
        <section className="panel min-w-0 lg:row-span-2">
          <h2 className="font-display text-2xl font-bold text-[var(--night)]">{t('route')}</h2>
          <p className="mt-2 mb-8 text-sm text-[var(--text-secondary)]">{cities.map(({ name }) => name).join(' → ')}</p>
          <ol>
            {days.map((day) => (
              <Day key={day.dayNumber} day={day} />
            ))}
          </ol>
        </section>
        {/* First on phones, beside the route on wide screens. */}
        <aside className="space-y-5 max-lg:order-first">
          <MakeYours texts="itineraries.use" path={`/api/v1/itineraries/${encodeURIComponent(key)}/use`} nights={days.length - 1} />
        </aside>
        <div className="space-y-5">
          <Costs itinerary={itinerary} />
          <section aria-label={t('bestTime')} className="on-dark rounded-2xl p-5 bg-[var(--night)] text-[var(--paper)]">
            <MapPin className="w-5 h-5 mb-3 text-[var(--sun-soft)]" aria-hidden />
            <p className="eyebrow">{t('bestTime')}</p>
            <p className="font-semibold mt-1">{itinerary.bestTime}</p>
          </section>
        </div>
      </div>
    </>
  );
}

function Hero({ itinerary }: { itinerary: ItineraryDetail }) {
  const { formatRupees } = useFormats();
  const t = useTranslations('itineraries');
  const common = useTranslations('common');
  const { key, title, dayCount } = itinerary;
  return (
    <header className="relative rounded-3xl overflow-hidden">
      <Cover src={itinerary.coverUrl} city={itinerary.cities[0]?.key} className="min-h-[420px] flex items-end">
        <div className="relative p-6 sm:p-12 pt-20 max-w-3xl min-w-0 text-[var(--paper)] max-sm:bg-[linear-gradient(transparent,rgba(36,24,34,0.45)_4rem)]">
          <p className="text-sm text-[var(--blush)]">
            {placeOf(itinerary)}
          </p>
          <h1 className="font-display text-4xl sm:text-6xl font-bold mt-2 break-words">{title}</h1>
          <p className="mt-4 text-sm sm:text-base text-[var(--night-text)]">{itinerary.description}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 mt-6 text-xs font-semibold">
            <li className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" aria-hidden />
              {common('days', { count: dayCount })} · {common('nights', { count: dayCount - 1 })}
            </li>
            <li className="flex items-center gap-1.5">
              <WalletCards className="w-4 h-4" aria-hidden />
              {t('guidePrice', { amount: formatRupees(itinerary.guidePriceInr) })}
            </li>
            <li>{itinerary.travelStyles.join(' · ')}</li>
          </ul>
        </div>
      </Cover>
      <SaveButton kind="itinerary" itemKey={key} name={title} />
    </header>
  );
}

function Day({ day }: { day: ItineraryDay }) {
  const { formatRupees } = useFormats();
  const t = useTranslations('itineraries.detail');
  return (
    <li className="group relative pl-10 pb-8 last:pb-0">
      <span
        aria-hidden
        className="absolute left-0 top-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-[var(--rust)] text-white"
      >
        {day.dayNumber}
      </span>
      <span aria-hidden className="absolute left-3.5 top-7 bottom-0 w-px bg-[var(--blush)] group-last:hidden" />
      <p className="text-xs uppercase tracking-wider text-[var(--rust)]">
        {t('day', { number: day.dayNumber, city: day.city.name })}
      </p>
      <h3 className="font-display text-xl font-bold mt-1 break-words text-[var(--night)]">{day.title}</h3>
      <p className="text-sm mt-2 whitespace-pre-line break-words text-[var(--text-secondary)]">{day.description}</p>
      <ul className="mt-3 grid sm:grid-cols-2 gap-2 text-sm text-[var(--text-secondary)]">
        {day.activities.map((activity, i) => (
          <li key={i} className="flex items-start gap-2 min-w-0">
            <Check className="w-4 h-4 mt-0.5 shrink-0 text-[var(--rust)]" aria-hidden />
            <span className="min-w-0 break-words">{activity}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--text-muted)]">
        {t('dayCosts', {
          total: formatRupees(day.costInr),
          food: formatRupees(day.foodInr),
          transport: formatRupees(day.transportInr),
        })}
      </p>
      {day.note && <p className="mt-2 text-xs italic whitespace-pre-line text-[var(--text-muted)]">{day.note}</p>}
    </li>
  );
}

const COSTS = ['accommodation', 'food', 'localTransport', 'intercityTransport', 'activities', 'miscellaneous'] as const;

function Costs({ itinerary: { costBreakdown, guidePriceInr } }: { itinerary: ItineraryDetail }) {
  const { formatRupees } = useFormats();
  const t = useTranslations('itineraries.detail');
  return (
    <section aria-labelledby="guide-price" className="panel space-y-3">
      <h2 id="guide-price" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {t('costs')}
      </h2>
      <dl className="space-y-3 text-sm text-[var(--night)]">
        {COSTS.map((name) => (
          <div key={name} className="flex justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">{t(`breakdown.${name}`)}</dt>
            <dd className="font-semibold">{formatRupees(costBreakdown[name])}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 pt-3 border-t border-[var(--border-subtle)] font-bold">
          <dt>{t('total')}</dt>
          <dd>{formatRupees(guidePriceInr)}</dd>
        </div>
      </dl>
      <p className="text-xs text-[var(--text-muted)]">{t('costNote')}</p>
    </section>
  );
}

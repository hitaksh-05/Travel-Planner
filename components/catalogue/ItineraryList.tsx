'use client';

import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { EmptyState, WhenLoaded } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { MORE_LINK, Page, PageTitle } from '@/components/ui/Page';
import { useItineraries } from '@/lib/client/queries';
import { useFilters } from '@/lib/client/useFilters';
import { BUDGET_CATEGORIES, type ItinerarySummary } from '@/lib/domain/types';
import { ItineraryCard } from './ItineraryCard';
import { distinct, filterOptions, oneOf } from './options';

/** Fewest and most days. */
const DURATIONS = ['1-5', '6-8', '9-14', '15-999'] as const;
type Compare = (a: ItinerarySummary, b: ItinerarySummary) => number;
const SORTS = {
  /** As the server has them. */
  recommended: () => 0,
  shortest: (a, b) => a.dayCount - b.dayCount,
  longest: (a, b) => b.dayCount - a.dayCount,
  cheapest: (a, b) => a.guidePriceInr - b.guidePriceInr,
  priciest: (a, b) => b.guidePriceInr - a.guidePriceInr,
} satisfies Record<string, Compare>;
const SORT_NAMES = Object.keys(SORTS) as (keyof typeof SORTS)[];

const NONE = { q: '', region: '', style: '', duration: '', budget: '', sort: 'recommended' };

export function ItineraryList() {
  const t = useTranslations('itineraries');
  const common = useTranslations('common');
  const [filters, change] = useFilters(NONE);
  const { q, region, style } = filters;
  const duration = oneOf(DURATIONS, filters.duration);
  const budget = oneOf(BUDGET_CATEGORIES, filters.budget);
  const sort = oneOf(SORT_NAMES, filters.sort) || 'recommended';

  const all = useItineraries().data ?? [];
  const itineraries = useItineraries({ q, region, style });
  const [fewest, most] = duration ? duration.split('-').map(Number) : [0, Infinity];
  const choose = (list: ItinerarySummary[]) =>
    list
      .filter(({ dayCount }) => dayCount >= fewest && dayCount <= most)
      .filter(({ budgetCategory }) => !budget || budgetCategory === budget)
      .sort(SORTS[sort]);
  const select = (name: keyof typeof NONE, value: string) => ({
    label: t(name === 'q' ? 'search' : name),
    value,
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });
  // One from the address stays a choice, so that it can be seen and changed.
  const withCurrent = (values: string[], current: string) => distinct([...values, ...(current ? [current] : [])]);

  return (
    <Page>
      <PageTitle city="jaipur" eyebrow={t('eyebrow')} title={t('title')} text={t('text')} />
      <section aria-label={t('refine')} className="panel space-y-4">
        <TextField type="search" maxLength={100} placeholder={t('searchExample')} {...select('q', q)} />
        <p aria-hidden className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
          <SlidersHorizontal className="w-4 h-4" /> {t('refine')}
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <SelectField
            {...select('region', region)}
            options={filterOptions(common('all'), withCurrent(all.map((item) => item.region), region))}
          />
          <SelectField
            {...select('style', style)}
            options={filterOptions(common('all'), withCurrent(all.flatMap((item) => item.travelStyles), style))}
          />
          <SelectField
            {...select('duration', duration)}
            options={filterOptions(common('all'), DURATIONS, (value) => t(`durations.${value}`))}
          />
          <SelectField
            {...select('budget', budget)}
            options={filterOptions(common('all'), BUDGET_CATEGORIES, (value) => t(`budgets.${value}`))}
          />
          <SelectField {...select('sort', sort)} options={SORT_NAMES.map((value) => ({ value, label: t(`sorts.${value}`) }))} />
        </div>
      </section>
      <WhenLoaded of={itineraries}>
        {(data) => {
          const shown = choose(data);
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <p role="status" className="text-sm text-[var(--text-muted)]">
                  {itineraries.updating ? common('updating') : t('found', { count: shown.length })}
                </p>
                <Link href="/profile?tab=saved" className={MORE_LINK}>
                  {t('saved')} <ArrowRight className="w-4 h-4" aria-hidden />
                </Link>
              </div>
              {shown.length === 0 && !itineraries.updating && (
                <EmptyState title={t('none')}>
                  <p>{t('noneText')}</p>
                  <Button variant="dark" onClick={() => change(NONE)}>
                    {t('reset')}
                  </Button>
                </EmptyState>
              )}
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
                {shown.map((itinerary) => (
                  <ItineraryCard key={itinerary.key} itinerary={itinerary} heading="h2" />
                ))}
              </div>
            </div>
          );
        }}
      </WhenLoaded>
    </Page>
  );
}

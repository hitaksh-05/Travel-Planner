'use client';

import { ArrowRight, CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, buttonClass } from '@/components/ui/Button';
import { EmptyState, WhenLoaded } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { MORE_LINK, Page, PageTitle } from '@/components/ui/Page';
import { useCities } from '@/lib/client/queries';
import { useFilters } from '@/lib/client/useFilters';
import { cityLimit } from '@/lib/domain/citySearch';
import { COST_LEVELS, REGIONS } from '@/lib/domain/types';
import { CityCard } from './CityCard';
import { distinct, filterOptions, oneOf } from './options';

const NONE = { q: '', region: '', costLevel: '' };

export function Explore() {
  const t = useTranslations('explore');
  const common = useTranslations('common');
  const levels = useTranslations('cityCard.costLevel');
  const [filters, change] = useFilters(NONE);
  const costLevel = oneOf(COST_LEVELS, filters.costLevel);
  const all = useCities();
  // Admins can enter other regions.
  const regions = distinct([...REGIONS, ...(all.data ?? []).flatMap(({ region }) => region.split('/'))]);
  const cities = useCities({ q: filters.q, region: filters.region, costLevel: costLevel || undefined });
  return (
    <Page>
      <PageTitle city="tokyo" eyebrow={t('eyebrow')} title={t('title')} text={t('text')}>
        <Link href="/trips/new" className={buttonClass('primary')}>
          <CalendarPlus className="w-4 h-4" aria-hidden /> {t('plan')}
        </Link>
      </PageTitle>
      <div className="panel grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sm:col-span-2">
          <TextField
            label={t('search')}
            type="search"
            value={filters.q}
            maxLength={100}
            onChange={(event) => change({ q: event.target.value })}
            placeholder={t('searchExample')}
          />
        </div>
        <SelectField
          label={t('region')}
          value={filters.region}
          onChange={(event) => change({ region: event.target.value })}
          // One from the address stays a choice, so that it can be seen and changed.
          options={filterOptions(common('all'), distinct([...regions, ...(filters.region ? [filters.region] : [])]))}
        />
        <SelectField
          label={t('cost')}
          value={costLevel}
          onChange={(event) => change({ costLevel: event.target.value })}
          options={filterOptions(common('all'), COST_LEVELS, levels)}
        />
      </div>
      <WhenLoaded of={cities}>
        {(data) => (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p role="status" className="text-sm text-[var(--text-muted)]">
                {cities.updating
                  ? common('updating')
                  : t(data.length < cityLimit(filters.q) ? 'found' : 'foundFirst', { count: data.length })}
              </p>
              <Link href="/profile?tab=saved" className={MORE_LINK}>
                {t('saved')} <ArrowRight className="w-4 h-4" aria-hidden />
              </Link>
            </div>
            {data.length === 0 && !cities.updating && (
              <EmptyState title={t('none')}>
                <p>{t('noneText')}</p>
                <Button variant="dark" onClick={() => change(NONE)}>
                  {t('reset')}
                </Button>
              </EmptyState>
            )}
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
              {data.map((city) => (
                <CityCard key={city.key} city={city} heading="h2" />
              ))}
            </div>
          </div>
        )}
      </WhenLoaded>
      <p className="text-xs text-[var(--text-muted)]">
        {t.rich('credit', {
          site: (text) => (
            <a href="https://www.geonames.org" className="underline">
              {text}
            </a>
          ),
          bank: (text) => (
            <a href="https://www.worldbank.org/en/programs/icp" className="underline">
              {text}
            </a>
          ),
          licence: (text) => (
            <a href="https://creativecommons.org/licenses/by/4.0/" className="underline">
              {text}
            </a>
          ),
        })}
      </p>
    </Page>
  );
}

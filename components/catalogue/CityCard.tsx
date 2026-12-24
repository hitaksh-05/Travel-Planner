'use client';

import { CalendarPlus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { WhenLoaded } from '@/components/ui/Feedback';
import { CARD } from '@/components/ui/Page';
import { formatRupees } from '@/lib/client/format';
import { useCityActivities } from '@/lib/client/queries';
import type { City } from '@/lib/domain/types';
import { Cover } from './Cover';
import { whereIs } from './options';
import { SaveButton } from './SaveButton';
import { usePriceText } from './usePriceText';

export function CityCard({ city, heading: Heading }: { city: City; heading: 'h2' | 'h3' }) {
  const t = useTranslations('cityCard');
  const [open, setOpen] = useState(false);
  const { key, name } = city;
  return (
    <article className={`${CARD} relative`}>
      <Cover src={city.imageUrl}>
        <p className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--deep-forest)] text-[var(--soft-sand)]">
          {t(`costLevel.${city.costLevel}`)}
        </p>
        <div className="absolute bottom-4 inset-x-4">
          <Heading className="font-display text-2xl font-bold text-[var(--warm-ivory)]">{name}</Heading>
          <p className="text-xs text-[var(--soft-sand)]">
            {whereIs(city)} · {city.region}
          </p>
        </div>
      </Cover>
      <SaveButton kind="city" itemKey={key} name={name} />
      <div className="p-5 space-y-4">
        {city.description && <p className="text-sm line-clamp-2 text-[var(--text-secondary)]">{city.description}</p>}
        <p className="text-xs text-[var(--text-muted)]">
          <span className="block text-sm font-semibold text-[var(--deep-forest)]">
            {t('daily', { amount: formatRupees(city.dailyCostInr) })}
          </span>
          {city.costFromCountry ? t('noteCountry', { country: city.countryName }) : t('note')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/trips/new?city=${encodeURIComponent(key)}`}
            aria-label={t('planTo', { name })}
            className={buttonClass('primary', 'flex-1 !px-3 whitespace-nowrap')}
          >
            <CalendarPlus className="w-4 h-4" aria-hidden /> {t('plan')}
          </Link>
          <Button
            variant="outline"
            className="flex-1 !px-3"
            aria-label={t('activitiesIn', { name })}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Sparkles className="w-4 h-4" aria-hidden /> {t('activities')}
          </Button>
        </div>
        {open && <Activities cityKey={key} />}
      </div>
    </article>
  );
}

function Activities({ cityKey }: { cityKey: string }) {
  const t = useTranslations('cityCard');
  const activities = useCityActivities(cityKey);
  const priceText = usePriceText();
  return (
    <div className="pt-4 border-t border-[var(--border-subtle)] text-sm">
      <WhenLoaded of={activities}>
        {(data) =>
          data.length === 0 ? (
            <p className="text-[var(--text-muted)]">{t('noActivities')}</p>
          ) : (
            <ul className="space-y-2">
              {data.map(({ key, name, costInr }) => (
                <li key={key} className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-semibold text-[var(--deep-forest)]">{name}</span>
                  <span className="text-[var(--text-muted)]">{priceText(costInr)}</span>
                </li>
              ))}
            </ul>
          )
        }
      </WhenLoaded>
    </div>
  );
}

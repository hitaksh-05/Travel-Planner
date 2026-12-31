'use client';

import { CalendarPlus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { WhenLoaded } from '@/components/ui/Feedback';
import { CARD } from '@/components/ui/Page';
import { fromPriceLevels } from '@/lib/data/countries';
import { useFormats } from '@/lib/client/useFormats';
import { useCityPlaces, useFoundCity } from '@/lib/client/queries';
import type { City } from '@/lib/domain/types';
import { Cover } from './Cover';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { PhotoCredit } from './PhotoCredit';
import { PlacesCredit, PlacesNote } from './PlacesNote';
import { SaveButton } from './SaveButton';
import { usePriceText } from './usePriceText';

/** So many are shown until someone asks for all. */
const SHOWN = 8;

export function CityCard({ city: given, heading: Heading }: { city: City; heading: 'h2' | 'h3' }) {
  const whereIs = useWhereIs();
  const { formatRupees, countryName } = useFormats();
  const city = useFoundCity(given);
  const t = useTranslations('cityCard');
  const [open, setOpen] = useState(false);
  const { key, name } = city;
  return (
    <article className={`${CARD} relative`}>
      <Cover src={city.imageUrl} city={key}>
        <p className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--night)] text-[var(--blush)]">
          {t(`costLevel.${city.costLevel}`)}
        </p>
        <div className="absolute bottom-4 inset-x-4">
          <Heading className="font-display text-2xl font-bold text-[var(--paper)]">{name}</Heading>
          <p className="text-xs text-[var(--blush)]">
            {whereIs(city)} · {city.region}
          </p>
        </div>
      </Cover>
      <SaveButton kind="city" itemKey={key} name={name} />
      <div className="p-5 space-y-4">
        <PhotoCredit of={city} />
        {city.description && <p className="text-sm line-clamp-2 text-[var(--text-secondary)]">{city.description}</p>}
        <p className="text-xs text-[var(--text-muted)]">
          <span className="block text-sm font-semibold text-[var(--night)]">
            {t('daily', { amount: formatRupees(city.dailyCostInr) })}
          </span>
          {city.costFromCountry
              ? t(fromPriceLevels(city.countryCode) ? 'noteWorldBank' : 'noteCountry', {
                  country: countryName(city.countryCode, city.countryName),
                })
              : t('note')}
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
  const { status, ...activities } = useCityPlaces(cityKey);
  const priceText = usePriceText();
  const [all, setAll] = useState(false);
  return (
    <div className="pt-4 space-y-3 border-t border-[var(--border-subtle)] text-sm">
      <WhenLoaded of={activities}>
        {(data) => (
          <>
            {data.length === 0 && status !== 'looking' && <p className="text-[var(--text-muted)]">{t('noActivities')}</p>}
            <ul className="space-y-2">
              {data.slice(0, all ? undefined : SHOWN).map(({ key, name, costInr, openingHours }) => (
                <li key={key} className="flex flex-wrap justify-between gap-x-3">
                  <span dir="auto" className="min-w-0 break-words font-semibold text-[var(--night)]">{name}</span>
                  <span className="text-[var(--text-muted)]">{priceText(costInr)}</span>
                  {openingHours && <span className="w-full break-words text-xs text-[var(--text-muted)]">{t('hours', { hours: openingHours })}</span>}
                </li>
              ))}
            </ul>
            {!all && data.length > SHOWN && (
              <Button variant="outline" onClick={() => setAll(true)}>
                {t('showAll', { count: data.length })}
              </Button>
            )}
            <PlacesNote status={status} />
            <PlacesCredit of={data} hours />
          </>
        )}
      </WhenLoaded>
    </div>
  );
}

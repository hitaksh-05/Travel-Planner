'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { WhenLoaded } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { useCities } from '@/lib/client/queries';
import type { City } from '@/lib/domain/types';

export type ChosenCity = Pick<City, 'key' | 'name' | 'admin' | 'countryName' | 'countryCode' | 'imageUrl' | 'imageCredit'>;

interface CityPickerProps {
  /** In the order of the route. */
  chosen: ChosenCity[];
  /** For each chosen city. */
  nights: number[];
  onChange(chosen: ChosenCity[]): void;
}

/** Chooses the cities of a new trip. */
export function CityPicker({ chosen, nights, onChange }: CityPickerProps) {
  const whereIs = useWhereIs();
  const t = useTranslations('newTrip.cities');
  const common = useTranslations('common');
  const [q, setQ] = useState('');
  const cities = useCities({ q });
  const hintId = useId();
  const isChosen = (key: string) => chosen.some((city) => city.key === key);
  const remove = (key: string) => onChange(chosen.filter((city) => city.key !== key));
  const add = ({ key, name, admin, countryName, countryCode, imageUrl, imageCredit }: City) =>
    onChange([...chosen, { key, name, admin, countryName, countryCode, imageUrl, imageCredit }]);

  return (
    <fieldset className="space-y-4 min-w-0" aria-describedby={hintId}>
      <legend className="field-label">{t('title')}</legend>
      <p id={hintId} className="field-hint">
        {t('hint')}
      </p>
      {chosen.length > 0 && (
        <div className="space-y-2">
          <ol aria-label={t('chosen')} className="space-y-2">
            {chosen.map(({ key, name, ...place }, i) => (
              <li key={key} className="flex items-center gap-3 px-4 py-2 rounded-xl text-sm bg-[var(--ivory-dim)]">
                <span aria-hidden className="font-semibold text-[var(--terracotta)]">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <span className="font-semibold text-[var(--deep-forest)]">{name}</span>{' '}
                  <span className="text-[var(--text-muted)]">{whereIs({ name, ...place })}</span>
                </span>
                <span className="text-[var(--text-secondary)]">
                  {nights[i] === 0 ? t('dayVisit') : common('nights', { count: nights[i] })}
                </span>
                <button type="button" className="icon-button" aria-label={t('remove', { name })} onClick={() => remove(key)}>
                  <X className="w-4 h-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
          <p className="field-hint">{t('split')}</p>
        </div>
      )}
      <TextField
        label={t('search')}
        type="search"
        placeholder={t('searchExample')}
        value={q}
        maxLength={100}
        onChange={(event) => setQ(event.target.value)}
        // Enter would create the trip.
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      <WhenLoaded of={cities}>
        {(data) =>
          data.length === 0 ? (
            <p role="status" className="field-hint">{t('none')}</p>
          ) : (
            <div role="group" aria-label={t('choices')} className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto p-1 -m-1">
              {data.map((city) => (
                <button
                  key={city.key}
                  type="button"
                  aria-pressed={isChosen(city.key)}
                  onClick={() => (isChosen(city.key) ? remove(city.key) : add(city))}
                  className="group min-w-0 p-3 rounded-xl text-left text-xs cursor-pointer bg-[var(--ivory-dim)] border border-[var(--border-subtle)] aria-pressed:bg-[var(--deep-forest)] aria-pressed:text-[var(--warm-ivory)]"
                >
                  <span className="block font-semibold break-words">{city.name}</span>
                  <span className="text-[var(--text-muted)] group-aria-pressed:text-[#CFC2A8]">{whereIs(city)}</span>
                </button>
              ))}
            </div>
          )
        }
      </WhenLoaded>
    </fieldset>
  );
}

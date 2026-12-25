'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Cover } from '@/components/catalogue/Cover';
import { coverOf } from '@/components/catalogue/coverOf';
import { PhotoCredit } from '@/components/catalogue/PhotoCredit';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { SelectField } from '@/components/ui/Field';
import { ApiError } from '@/lib/client/api';
import { dropDraft, keepDraft, readDraft } from '@/lib/client/draft';
import { useFormats } from '@/lib/client/useFormats';
import { useSend } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { useClientToken } from '@/lib/client/useClientToken';
import { useForm } from '@/lib/client/useForm';
import type { DateStr } from '@/lib/domain/dates';
import { splitEvenly } from '@/lib/domain/money';
import { startingDates } from '@/lib/domain/timing';
import { readTripStart } from '@/lib/domain/tripLinks';
import type { City, Me, TripView } from '@/lib/domain/types';
import { CityPicker, type ChosenCity } from './CityPicker';
import { readTripValues, TripFields, useNights, type TripValues } from './TripFields';

export interface FormStart {
  me: Me;
  today: DateStr;
  /** The first city, if the page was opened for one. */
  city: City | 'missing' | null;
}

/** As typed. */
interface Values extends TripValues {
  currency: string;
  cities: ChosenCity[];
}

const DRAFT = 'new-trip';

export function NewTripForm({ me, today, city }: FormStart) {
  const { currencyOptions: CURRENCY_OPTIONS } = useFormats();
  const t = useTranslations('newTrip');
  const common = useTranslations('common');
  const router = useRouter();
  const client = useQueryClient();
  const send = useSend();
  const token = useClientToken();
  const params = useSearchParams();

  const [draft] = useState(() => readDraft<Values>(me.id, DRAFT));
  useEffect(() => dropDraft(me.id, DRAFT), [me.id]);
  const [values, setValues] = useState<Values>(
    () =>
      draft ?? {
        ...startingDates(today),
        title: '',
        travellers: '1',
        currency: me.currency,
        target: '',
        note: '',
        coverUrl: '',
        cities: city && city !== 'missing' ? [city] : [],
        ...readTripStart(params),
      },
  );
  const change = (changes: Partial<Values>) => setValues((current) => ({ ...current, ...changes }));

  const { cities } = values;
  const stops = splitEvenly(useNights(values), cities.length);

  const { onSubmit, busy, error, fields } = useForm(async () => {
    const { currency, cities } = values;
    const trip = {
      ...readTripValues(values, currency),
      currency,
      stops: cities.map(({ key }, i) => ({ cityKey: key, nights: stops[i] })),
    };
    try {
      const { id } = await send<TripView>('POST', '/api/v1/trips', { ...trip, clientToken: token.tokenFor(trip) });
      token.renew();
      void client.invalidateQueries({ queryKey: queryKeys.trips });
      router.push(`/trips/${id}`);
      return 'leaving';
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'LOGIN_REQUIRED') keepDraft(me.id, DRAFT, values);
      throw failure;
    }
  });

  // The link counts once it is complete, so that no half-typed address is asked for.
  const [cover, setCover] = useState(values.coverUrl);
  const picture = coverOf(cover.startsWith('https://') ? cover : null, cities);

  return (
    <div className="rounded-3xl overflow-hidden bg-white border border-[var(--border-subtle)]">
      <Cover src={picture.imageUrl} className="h-52">
        <div className="absolute bottom-6 inset-x-5 sm:inset-x-8">
          <p className="eyebrow">{t('preview')}</p>
          <p dir="auto" className="font-display text-3xl font-bold line-clamp-2 break-words text-[var(--paper)]">
            {values.title.trim() || t('untitled')}
          </p>
          <PhotoCredit of={picture} className="mt-1 text-[var(--blush)]" />
        </div>
      </Cover>
      <form onSubmit={onSubmit} className="p-5 sm:p-8 space-y-8">
        {draft && <p className="field-hint" role="status">{t('restored')}</p>}
        {!draft && city === 'missing' && <p className="field-hint">{t('cityMissing')}</p>}
        <TripFields values={values} change={change} fields={fields} onCoverDone={setCover}>
          <SelectField
            label={t('fields.currency')}
            name="currency"
            options={CURRENCY_OPTIONS}
            value={values.currency}
            error={fields.currency}
            onChange={(event) => change({ currency: event.target.value })}
          />
        </TripFields>
        <CityPicker chosen={cities} nights={stops} onChange={(cities) => change({ cities })} />
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <Link href="/trips" className={buttonClass('outline')}>
            {common('cancel')}
          </Link>
          <Button type="submit" busy={busy}>
            {busy ? t('busy') : t('submit')}
            {!busy && <ArrowRight className="w-4 h-4" aria-hidden />}
          </Button>
        </div>
      </form>
    </div>
  );
}

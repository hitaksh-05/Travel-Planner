'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Cover } from '@/components/catalogue/Cover';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { Field, SelectField, TextField } from '@/components/ui/Field';
import { ApiError } from '@/lib/client/api';
import { dropDraft, keepDraft, readDraft } from '@/lib/client/draft';
import { CURRENCY_OPTIONS, parseMoneyInput } from '@/lib/client/format';
import { useSend } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { useClientToken } from '@/lib/client/useClientToken';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { addDays, isDateStr, nightsBetween, type DateStr } from '@/lib/domain/dates';
import { splitEvenly } from '@/lib/domain/money';
import { startingDates } from '@/lib/domain/timing';
import type { City, Me, TripView } from '@/lib/domain/types';
import { CityPicker, type ChosenCity } from './CityPicker';

export interface FormStart {
  me: Me;
  today: DateStr;
  /** The first city, if the page was opened for one. */
  city: City | 'missing' | null;
}

/** As typed. */
interface Values {
  title: string;
  startDate: string;
  endDate: string;
  travellers: string;
  currency: string;
  target: string;
  note: string;
  coverUrl: string;
  cities: ChosenCity[];
}

const DRAFT = 'new-trip';

export function NewTripForm({ me, today, city }: FormStart) {
  const t = useTranslations('newTrip');
  const common = useTranslations('common');
  const router = useRouter();
  const client = useQueryClient();
  const send = useSend();
  const token = useClientToken();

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
      },
  );
  const change = (changes: Partial<Values>) => setValues((current) => ({ ...current, ...changes }));

  const { startDate, endDate, cities } = values;
  // The last length that made sense. Half-typed dates come by on the way to a new one.
  const [nights, setNights] = useState(() => lengthOf(startDate, endDate) ?? 0);
  const stops = splitEvenly(nights, cities.length);

  const { onSubmit, busy, error, fields } = useForm(async () => {
    const { target, travellers, cities, coverUrl, ...rest } = values;
    const targetMinor = target.trim() === '' ? null : parseMoneyInput(target, values.currency);
    if (target.trim() !== '' && targetMinor === null) throw new FieldProblem({ targetMinor: t('fields.targetWrong') });
    const trip = {
      ...rest,
      travellers: Number(travellers),
      targetMinor,
      coverUrl: coverUrl.trim() || null,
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
  const picture = cover.startsWith('https://') ? cover : (cities.find(({ imageUrl }) => imageUrl)?.imageUrl ?? null);
  const input = (name: 'title' | 'startDate' | 'endDate' | 'travellers' | 'currency' | 'coverUrl') => ({
    name,
    value: values[name],
    error: fields[name],
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });

  return (
    <div className="rounded-3xl overflow-hidden bg-white border border-[var(--border-subtle)]">
      <Cover src={picture} className="h-52">
        <div className="absolute bottom-6 inset-x-5 sm:inset-x-8">
          <p className="eyebrow">{t('preview')}</p>
          <p dir="auto" className="font-display text-3xl font-bold line-clamp-2 break-words text-[var(--warm-ivory)]">
            {values.title.trim() || t('untitled')}
          </p>
        </div>
      </Cover>
      <form onSubmit={onSubmit} className="p-5 sm:p-8 space-y-8">
        {draft && <p className="field-hint" role="status">{t('restored')}</p>}
        {!draft && city === 'missing' && <p className="field-hint">{t('cityMissing')}</p>}
        <TextField label={t('fields.title')} placeholder={t('fields.titleExample')} dir="auto" required {...input('title')} />
        <div className="grid sm:grid-cols-2 gap-5">
          <TextField
            label={t('fields.startDate')}
            type="date"
            required
            {...input('startDate')}
            onChange={({ target: { value } }) =>
              change({ startDate: value, ...(isDateStr(value) && { endDate: addDays(value, nights) }) })
            }
          />
          <TextField
            label={t('fields.endDate')}
            type="date"
            required
            {...input('endDate')}
            onChange={({ target: { value } }) => {
              change({ endDate: value });
              setNights(lengthOf(startDate, value) ?? nights);
            }}
          />
          <TextField label={t('fields.travellers')} type="number" min={1} max={50} step={1} required {...input('travellers')} />
          <SelectField
            label={t('fields.currency')}
            options={CURRENCY_OPTIONS}
            {...input('currency')}
          />
        </div>
        <TextField
          label={t('fields.target')}
          hint={t('fields.targetHint')}
          name="targetMinor"
          inputMode="decimal"
          autoComplete="off"
          value={values.target}
          error={fields.targetMinor}
          onChange={(event) => change({ target: event.target.value })}
        />
        <Field label={t('fields.note')} error={fields.note}>
          {(props) => (
            <textarea
              {...props}
              name="note"
              rows={3}
              dir="auto"
              placeholder={t('fields.noteExample')}
              value={values.note}
              onChange={(event) => change({ note: event.target.value })}
            />
          )}
        </Field>
        <TextField
          label={t('fields.cover')}
          hint={t('fields.coverHint')}
          inputMode="url"
          autoComplete="off"
          {...input('coverUrl')}
          onBlur={() => setCover(values.coverUrl.trim())}
        />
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

/** In nights, or null while the dates make no trip. */
function lengthOf(start: string, end: string): number | null {
  if (!isDateStr(start) || !isDateStr(end)) return null;
  const nights = nightsBetween(start, end);
  return nights >= 0 ? nights : null;
}

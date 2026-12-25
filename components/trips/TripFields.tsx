'use client';

import { createTranslator, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Field, TextField } from '@/components/ui/Field';
import { parseMoneyInput } from '@/lib/client/format';
import { FieldProblem } from '@/lib/client/useForm';
import { addDays, isDateStr, nightsBetween } from '@/lib/domain/dates';
import trips from '@/messages/en.trips.json';

/** A trip's details, as typed. */
export interface TripValues {
  title: string;
  startDate: string;
  endDate: string;
  travellers: string;
  target: string;
  note: string;
  coverUrl: string;
}

const text = createTranslator({ locale: 'en', messages: trips, namespace: 'newTrip.fields' });

/** The details as the server takes them. Throws a `FieldProblem` for a target that is no amount. */
export function readTripValues({ title, startDate, endDate, travellers, target, note, coverUrl }: TripValues, currency: string) {
  const targetMinor = target.trim() === '' ? null : parseMoneyInput(target, currency);
  if (target.trim() !== '' && targetMinor === null) throw new FieldProblem({ targetMinor: text('targetWrong') });
  return { title, startDate, endDate, note, travellers: Number(travellers), targetMinor, coverUrl: coverUrl.trim() || null };
}

/** The last length that made sense. Half-typed dates come by on the way to a new one. */
export function useNights({ startDate, endDate }: Pick<TripValues, 'startDate' | 'endDate'>): number {
  const now = lengthOf(startDate, endDate);
  const [last, setLast] = useState(now ?? 0);
  if (now !== null && now !== last) setLast(now);
  return now ?? last;
}

function lengthOf(start: string, end: string): number | null {
  if (!isDateStr(start) || !isDateStr(end)) return null;
  const nights = nightsBetween(start, end);
  return nights >= 0 ? nights : null;
}

interface TripFieldsProps {
  values: TripValues;
  change(changes: Partial<TripValues>): void;
  /** Texts for refused inputs, by name. */
  fields: Record<string, string>;
  /** Gets the picture's link once it is complete, so that no half-typed address is asked for. */
  onCoverDone?(link: string): void;
  /** Of the target budget, where there is no input for it. */
  currency?: string;
  /** Beside the number of travellers. */
  children?: ReactNode;
}

/** The inputs for a trip's details. A new start date moves the end along. */
export function TripFields({ values, change, fields, onCoverDone, currency, children }: TripFieldsProps) {
  const t = useTranslations('newTrip.fields');
  const nights = useNights(values);
  const input = (name: 'title' | 'startDate' | 'endDate' | 'travellers' | 'coverUrl') => ({
    name,
    value: values[name],
    error: fields[name],
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });
  return (
    <>
      <TextField label={t('title')} placeholder={t('titleExample')} dir="auto" required {...input('title')} />
      <div className="grid sm:grid-cols-2 gap-5">
        <TextField
          label={t('startDate')}
          type="date"
          required
          {...input('startDate')}
          onChange={({ target: { value } }) =>
            change({ startDate: value, ...(isDateStr(value) && { endDate: addDays(value, nights) }) })
          }
        />
        <TextField label={t('endDate')} type="date" required {...input('endDate')} />
        <TextField label={t('travellers')} type="number" min={1} max={50} step={1} required {...input('travellers')} />
        {children}
      </div>
      <TextField
        label={t('target')}
        hint={currency ? t('targetHintIn', { currency }) : t('targetHint')}
        name="targetMinor"
        inputMode="decimal"
        autoComplete="off"
        value={values.target}
        error={fields.targetMinor}
        onChange={(event) => change({ target: event.target.value })}
      />
      <Field label={t('note')} error={fields.note}>
        {(props) => (
          <textarea
            {...props}
            name="note"
            rows={3}
            dir="auto"
            placeholder={t('noteExample')}
            value={values.note}
            onChange={(event) => change({ note: event.target.value })}
          />
        )}
      </Field>
      <TextField
        label={t('cover')}
        hint={t('coverHint')}
        inputMode="url"
        autoComplete="off"
        {...input('coverUrl')}
        onBlur={() => onCoverDone?.(values.coverUrl.trim())}
      />
    </>
  );
}

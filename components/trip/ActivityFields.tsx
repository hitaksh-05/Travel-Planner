import { createTranslator, useTranslations } from 'next-intl';
import { Field, SelectField, TextField } from '@/components/ui/Field';
import { moneyInput, parseMoneyInput } from '@/lib/client/format';
import { FieldProblem } from '@/lib/client/useForm';
import type { InCurrency } from '@/lib/client/useTripForm';
import { ACTIVITY_CATEGORIES, type PlannedActivity } from '@/lib/domain/types';
import trips from '@/messages/en.trips.json';

/** An activity's details, as typed. */
export interface ActivityValues {
  name: string;
  category: string;
  startTime: string;
  duration: string;
  cost: string;
  costBasis: string;
  note: string;
}

export const NO_VALUES: ActivityValues = {
  name: '', category: 'other', startTime: '', duration: '', cost: '', costBasis: 'person', note: '',
};

export function activityValues(activity: PlannedActivity, currency: string): ActivityValues {
  const { name, category, startTime, durationMin, costMinor, costBasis, note } = activity;
  return {
    name,
    category,
    startTime: startTime ?? '',
    duration: durationMin === null ? '' : String(durationMin),
    cost: costMinor === null ? '' : moneyInput(costMinor, currency),
    costBasis,
    note,
  };
}

const text = createTranslator({ locale: 'en', messages: trips, namespace: 'newTrip.fields' });

/** The details as the server takes them. Throws a `FieldProblem` for a cost that is no amount. */
export function readActivityValues({ duration, cost, startTime, currency, ...rest }: ActivityValues & InCurrency) {
  const isKnown = cost.trim() !== '';
  const costMinor = isKnown ? parseMoneyInput(cost, currency) : null;
  if (isKnown && costMinor === null) throw new FieldProblem({ costMinor: text('targetWrong') });
  return { ...rest, startTime: startTime || null, durationMin: duration === '' ? null : Number(duration), costMinor };
}

interface ActivityFieldsProps {
  values: ActivityValues;
  change(changes: Partial<ActivityValues>): void;
  /** Texts for refused inputs, by name. */
  fields: Record<string, string>;
  currency: string;
  /** Listed activities keep their name and type. */
  own: boolean;
}

export function ActivityFields({ values, change, fields, currency, own }: ActivityFieldsProps) {
  const t = useTranslations('trip.activity');
  return (
    <>
      {own && (
        <div className="grid sm:grid-cols-2 gap-4">
          <TextField
            label={t('name')}
            name="name"
            placeholder={t('nameExample')}
            dir="auto"
            required
            value={values.name}
            error={fields.name}
            onChange={(event) => change({ name: event.target.value })}
          />
          <SelectField
            label={t('category')}
            name="category"
            options={ACTIVITY_CATEGORIES.map((value) => ({ value, label: t(`categories.${value}`) }))}
            value={values.category}
            error={fields.category}
            onChange={(event) => change({ category: event.target.value })}
          />
        </div>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <TextField
          label={t('startTime')}
          name="startTime"
          type="time"
          value={values.startTime}
          error={fields.startTime}
          onChange={(event) => change({ startTime: event.target.value })}
        />
        <TextField
          label={t('duration')}
          name="durationMin"
          type="number"
          min={1}
          max={7 * 24 * 60}
          step={1}
          value={values.duration}
          error={fields.durationMin}
          onChange={(event) => change({ duration: event.target.value })}
        />
        <TextField
          label={t('cost')}
          hint={t('costHint', { currency })}
          name="costMinor"
          inputMode="decimal"
          autoComplete="off"
          value={values.cost}
          error={fields.costMinor}
          onChange={(event) => change({ cost: event.target.value })}
        />
        <SelectField
          label={t('basis')}
          name="costBasis"
          options={[
            { value: 'person', label: t('perPerson') },
            { value: 'group', label: t('perGroup') },
          ]}
          value={values.costBasis}
          error={fields.costBasis}
          onChange={(event) => change({ costBasis: event.target.value })}
        />
      </div>
      <Field label={t('note')} error={fields.note}>
        {(props) => (
          <textarea
            {...props}
            name="note"
            rows={2}
            dir="auto"
            value={values.note}
            onChange={(event) => change({ note: event.target.value })}
          />
        )}
      </Field>
    </>
  );
}

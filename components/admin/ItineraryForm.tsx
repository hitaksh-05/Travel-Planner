'use client';

import { useTranslations } from 'next-intl';
import { SelectField, TextField } from '@/components/ui/Field';
import { useStatus } from '@/components/ui/Status';
import { changedFields } from '@/lib/client/changedFields';
import { useForm } from '@/lib/client/useForm';
import { BUDGET_CATEGORIES, type AdminItinerary, type BudgetCategory } from '@/lib/domain/types';
import { DaysFields, useDays } from './DaysFields';
import { AreaField, EditFrame } from './EditFrame';
import { formValues } from './formValues';
import { useAdminSend } from './useAdmin';

const COSTS = ['accommodation', 'food', 'localTransport', 'intercityTransport', 'activities', 'miscellaneous'] as const;

/** `itinerary` is null for a new one. */
export function ItineraryForm({ itinerary, onClose }: { itinerary: AdminItinerary | null; onClose(): void }) {
  const t = useTranslations('admin.itineraries');
  const field = useTranslations('admin.itineraries.fields');
  const city = useTranslations('admin.cities.fields');
  const budgets = useTranslations('itineraries.budgets');
  const breakdown = useTranslations('itineraries.detail.breakdown');
  const bestTime = useTranslations('itineraries.detail')('bestTime');
  const common = useTranslations('common');
  const send = useAdminSend();
  const showStatus = useStatus();

  const form = useForm(async (values) => {
    const typed = readItinerary(values);
    if (itinerary) {
      const { key, ...before } = itinerary;
      await send('PATCH', `/api/v1/admin/itineraries/${key}`, changedFields(before, typed));
    } else {
      await send('POST', '/api/v1/admin/itineraries', { key: formValues(values).text('key'), ...typed });
    }
    showStatus(common('saved'));
    onClose();
  });
  // The texts are beside the wrong days once these change places.
  const days = useDays(itinerary?.days, form.clear);
  const { fields } = form;
  const text = (name: 'title' | 'country' | 'region' | 'bestTime' | 'guidePriceInr', label: string) => ({
    label,
    name,
    required: true,
    defaultValue: itinerary?.[name],
    error: fields[name],
  });
  const rupees = { type: 'number', min: 0, step: 1, required: true } as const;

  return (
    <EditFrame title={itinerary ? t('editTitle', { name: itinerary.title }) : t('newTitle')} form={form} onClose={onClose}>
      {!itinerary && <TextField label={city('key')} hint={city('keyHint')} name="key" required error={fields.key} />}
      <div className="grid sm:grid-cols-2 gap-5">
        <TextField {...text('title', field('title'))} />
        <TextField {...text('country', field('country'))} />
        <TextField {...text('region', city('region'))} />
        <TextField {...text('bestTime', bestTime)} />
        <SelectField
          label={field('budgetCategory')}
          name="budgetCategory"
          options={BUDGET_CATEGORIES.map((value) => ({ value, label: budgets(value) }))}
          defaultValue={itinerary?.budgetCategory}
          error={fields.budgetCategory}
        />
        <TextField {...text('guidePriceInr', field('guidePriceInr'))} {...rupees} />
      </div>
      <TextField
        label={field('coverUrl')}
        hint={city('imageHint')}
        name="coverUrl"
        inputMode="url"
        defaultValue={itinerary?.coverUrl ?? ''}
        error={fields.coverUrl}
      />
      <AreaField
        label={city('description')}
        name="description"
        defaultValue={itinerary?.description}
        error={fields.description}
      />
      <AreaField
        label={field('travelStyles')}
        hint={field('travelStylesHint')}
        name="travelStyles"
        defaultValue={itinerary?.travelStyles.join('\n')}
        error={fields.travelStyles}
      />
      <fieldset className="min-w-0 space-y-3">
        <legend className="field-label mb-3">{field('breakdown')}</legend>
        <div className="grid sm:grid-cols-3 gap-5">
          {COSTS.map((name) => (
            <TextField
              key={name}
              label={breakdown(name)}
              name={`costBreakdown.${name}`}
              defaultValue={itinerary?.costBreakdown[name] ?? 0}
              error={fields[`costBreakdown.${name}`]}
              {...rupees}
            />
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Check name="published" label={field('published')} defaultChecked={itinerary?.published} />
        <Check name="featured" label={field('featured')} defaultChecked={itinerary?.featured} />
      </div>
      <DaysFields days={days} fields={fields} />
    </EditFrame>
  );
}

function Check({ name, label, defaultChecked = false }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-3 min-h-11 text-sm cursor-pointer">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="w-5 h-5 accent-[var(--terracotta)]" />
      {label}
    </label>
  );
}

function readItinerary(form: FormData): Omit<AdminItinerary, 'key'> {
  const dayCount = [...form.keys()].filter((name) => /^days\.\d+\.cityKey$/.test(name)).length;
  const { raw, text, link, number, checked, lines } = formValues(form);
  return {
    title: text('title'),
    description: raw('description'),
    country: text('country'),
    region: text('region'),
    coverUrl: link('coverUrl'),
    travelStyles: lines('travelStyles'),
    bestTime: text('bestTime'),
    budgetCategory: text('budgetCategory') as BudgetCategory,
    guidePriceInr: number('guidePriceInr'),
    costBreakdown: {
      accommodation: number('costBreakdown.accommodation'),
      food: number('costBreakdown.food'),
      localTransport: number('costBreakdown.localTransport'),
      intercityTransport: number('costBreakdown.intercityTransport'),
      activities: number('costBreakdown.activities'),
      miscellaneous: number('costBreakdown.miscellaneous'),
    },
    featured: checked('featured'),
    published: checked('published'),
    days: Array.from({ length: dayCount }, (_, i) => ({
      cityKey: text(`days.${i}.cityKey`),
      title: text(`days.${i}.title`),
      description: raw(`days.${i}.description`),
      activities: lines(`days.${i}.activities`),
      costInr: number(`days.${i}.costInr`),
      foodInr: number(`days.${i}.foodInr`),
      transportInr: number(`days.${i}.transportInr`),
      note: raw(`days.${i}.note`),
    })),
  };
}

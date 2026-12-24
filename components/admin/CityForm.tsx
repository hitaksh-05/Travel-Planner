'use client';

import { useTranslations } from 'next-intl';
import { SelectField, TextField } from '@/components/ui/Field';
import { useStatus } from '@/components/ui/Status';
import { changedFields } from '@/lib/client/changedFields';
import { useForm } from '@/lib/client/useForm';
import { COST_LEVELS, type AdminCity, type CostLevel } from '@/lib/domain/types';
import { AreaField, EditFrame } from './EditFrame';
import { formValues } from './formValues';
import { useAdminSend } from './useAdmin';

/** `city` is null for a new one. */
export function CityForm({ city, onClose }: { city: AdminCity | null; onClose(): void }) {
  const t = useTranslations('admin.cities');
  const field = useTranslations('admin.cities.fields');
  const levels = useTranslations('cityCard.costLevel');
  const common = useTranslations('common');
  const send = useAdminSend();
  const showStatus = useStatus();

  const form = useForm(async (values) => {
    const typed = readCity(values);
    if (city) {
      const { key, ...before } = city;
      await send('PATCH', `/api/v1/admin/cities/${key}`, changedFields(before, typed));
    } else {
      await send('POST', '/api/v1/admin/cities', { key: formValues(values).text('key'), ...typed });
    }
    showStatus(common('saved'));
    onClose();
  });
  const { fields } = form;
  const text = (name: 'name' | 'admin' | 'countryName' | 'countryCode' | 'region' | 'lat' | 'lng' | 'dailyCostInr' | 'popularity') => ({
    label: field(name),
    name,
    required: true,
    defaultValue: city?.[name],
    error: fields[name],
  });

  return (
    <EditFrame title={city ? t('editTitle', { name: city.name }) : t('newTitle')} form={form} onClose={onClose}>
      {!city && <TextField label={field('key')} hint={field('keyHint')} name="key" required error={fields.key} />}
      <div className="grid sm:grid-cols-2 gap-5">
        <TextField {...text('name')} />
        <TextField {...text('countryName')} />
        <TextField {...text('countryCode')} hint={field('countryCodeHint')} />
        <TextField {...text('admin')} required={false} />
        <TextField {...text('region')} />
        <TextField {...text('lat')} type="number" min={-90} max={90} step="any" />
        <TextField {...text('lng')} type="number" min={-180} max={180} step="any" />
        <SelectField
          label={field('costLevel')}
          name="costLevel"
          options={COST_LEVELS.map((value) => ({ value, label: levels(value) }))}
          defaultValue={city?.costLevel}
          error={fields.costLevel}
        />
        <TextField {...text('dailyCostInr')} type="number" min={0} step={1} />
        <TextField {...text('popularity')} hint={field('popularityHint')} type="number" min={0} max={100} step={1} />
      </div>
      <TextField
        label={field('imageUrl')}
        hint={field('imageHint')}
        name="imageUrl"
        inputMode="url"
        defaultValue={city?.imageUrl ?? ''}
        error={fields.imageUrl}
      />
      <AreaField label={field('description')} name="description" defaultValue={city?.description} error={fields.description} />
      <AreaField
        label={field('aliases')}
        hint={field('aliasesHint')}
        name="aliases"
        defaultValue={city?.aliases.join('\n')}
        error={fields.aliases}
      />
    </EditFrame>
  );
}

function readCity(form: FormData): Omit<AdminCity, 'key'> {
  const { raw, text, link, number, lines } = formValues(form);
  return {
    name: text('name'),
    aliases: lines('aliases'),
    countryName: text('countryName'),
    countryCode: text('countryCode'),
    admin: text('admin'),
    region: text('region'),
    lat: number('lat'),
    lng: number('lng'),
    imageUrl: link('imageUrl'),
    description: raw('description'),
    costLevel: text('costLevel') as CostLevel,
    dailyCostInr: number('dailyCostInr'),
    popularity: number('popularity'),
  };
}

'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { changedFields } from '@/lib/client/changedFields';
import { useFormats } from '@/lib/client/useFormats';
import { useSend, useSetMe } from '@/lib/client/queries';
import { useForm } from '@/lib/client/useForm';
import type { Me } from '@/lib/domain/types';

export function DetailsForm({ me }: { me: Me }) {
  const { currencyOptions: CURRENCY_OPTIONS } = useFormats();
  const t = useTranslations('profile.details');
  const common = useTranslations('common');
  const send = useSend();
  const setMe = useSetMe();
  const showStatus = useStatus();
  // What the form showed last, not what the account has now: another tab may have
  // changed it, and a field that was not touched here must not undo that.
  const [shown, setShown] = useState({ name: me.name, photoUrl: me.photoUrl ?? '', currency: me.currency });
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const typed = {
      name: String(values.get('name')),
      photoUrl: String(values.get('photoUrl')).trim(),
      currency: String(values.get('currency')),
    };
    await setMe(await send<Me>('PATCH', '/api/v1/me', changedFields(shown, typed)));
    setShown(typed);
    showStatus(common('saved'));
  });
  return (
    <Panel title={t('title')}>
      <form onSubmit={onSubmit} className="space-y-5 max-w-lg">
        <TextField label={t('name')} hint={t('nameHint')} name="name" autoComplete="name" dir="auto" required defaultValue={me.name} error={fields.name} />
        <TextField
          label={t('photo')}
          hint={t('photoHint')}
          name="photoUrl"
          inputMode="url"
          autoComplete="off"
          defaultValue={me.photoUrl ?? ''}
          error={fields.photoUrl}
        />
        <SelectField
          label={t('currency')}
          hint={t('currencyHint')}
          name="currency"
          options={CURRENCY_OPTIONS}
          defaultValue={me.currency}
          error={fields.currency}
        />
        <FormError>{error}</FormError>
        <Button type="submit" busy={busy}>
          {busy ? common('saving') : common('save')}
        </Button>
      </form>
    </Panel>
  );
}

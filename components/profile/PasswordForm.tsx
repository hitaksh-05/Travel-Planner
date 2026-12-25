'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useSend } from '@/lib/client/queries';
import { FieldProblem, useForm } from '@/lib/client/useForm';

export function PasswordForm() {
  const t = useTranslations('profile.password');
  const common = useTranslations('common');
  const account = useTranslations('account.fields');
  const send = useSend();
  const form = useRef<HTMLFormElement>(null);
  const [done, setDone] = useState(false);
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    setDone(false);
    const newPassword = values.get('newPassword');
    if (newPassword !== values.get('repeat')) throw new FieldProblem({ repeat: account('mismatch') });
    await send('POST', '/api/auth/change-password', { currentPassword: values.get('currentPassword'), newPassword });
    form.current?.reset();
    setDone(true);
  });
  const field = (name: 'currentPassword' | 'newPassword' | 'repeat') => ({
    name,
    type: 'password',
    autoComplete: name === 'currentPassword' ? 'current-password' : 'new-password',
    required: true,
    error: fields[name],
  });
  return (
    <Panel title={t('title')}>
      <form ref={form} onSubmit={onSubmit} className="space-y-5 max-w-lg">
        <TextField label={t('current')} {...field('currentPassword')} />
        <TextField label={t('new')} hint={account('passwordHint')} {...field('newPassword')} />
        <TextField label={t('repeat')} {...field('repeat')} />
        <FormError>{error}</FormError>
        <Button type="submit" busy={busy}>
          {busy ? common('saving') : t('submit')}
        </Button>
      </form>
      <p role="status" className="empty:!mt-0 text-sm font-semibold text-[var(--deep-forest)]">
        {done && t('done')}
      </p>
    </Panel>
  );
}

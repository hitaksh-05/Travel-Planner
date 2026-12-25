'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useSend } from '@/lib/client/queries';
import { useForm } from '@/lib/client/useForm';
import type { Me } from '@/lib/domain/types';

/** The address changes later, when the link that this sends is used. */
export function EmailForm({ me }: { me: Me }) {
  const t = useTranslations('profile.email');
  const send = useSend();
  const form = useRef<HTMLFormElement>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    setSentTo(null);
    const email = String(values.get('email')).trim();
    await send('POST', '/api/auth/change-email', { email, password: values.get('password'), returnTo: '/profile' });
    form.current?.reset();
    setSentTo(email);
  });
  return (
    <Panel title={t('title')}>
      <p className="text-sm break-words text-[var(--text-secondary)]">
        {t.rich('current', { email: me.email, b: (text) => <strong>{text}</strong> })} {!me.emailConfirmed && t('unconfirmed')}
      </p>
      <form ref={form} onSubmit={onSubmit} className="space-y-5 max-w-lg">
        <TextField label={t('email')} name="email" type="email" autoComplete="email" required error={fields.email} />
        <TextField
          label={t('password')}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={fields.password}
        />
        <FormError>{error}</FormError>
        <Button type="submit" busy={busy}>
          {busy ? t('busy') : t('submit')}
        </Button>
      </form>
      <p role="status" className="empty:!mt-0 text-sm font-semibold break-words text-[var(--deep-forest)]">
        {sentTo && t('sent', { email: sentTo })}
      </p>
    </Panel>
  );
}

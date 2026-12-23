'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { api } from '@/lib/client/api';
import { useForm } from '@/lib/client/useForm';
import { accountPage } from '@/lib/domain/pages';
import { Heading } from './AccountPage';

/** Says the same for every address, so that nobody learns who has an account. */
export function ForgotPasswordForm({ returnTo }: { returnTo: string | null }) {
  const t = useTranslations('account');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const email = String(values.get('email'));
    await api('POST', '/api/auth/request-password-reset', { email, returnTo: returnTo ?? undefined });
    setSentTo(email);
  });

  return (
    <>
      {sentTo === null ? (
        <>
          <Heading title={t('forgot.title')} text={t('forgot.text')} />
          <form method="post" onSubmit={onSubmit} className="space-y-5">
            <FormError>{error}</FormError>
            <TextField
              label={t('fields.email')}
              name="email"
              type="email"
              autoComplete="username"
              placeholder={t('fields.emailExample')}
              required
              error={fields.email}
            />
            <Button type="submit" busy={busy} className="w-full">
              {busy ? t('forgot.busy') : t('forgot.submit')}
            </Button>
          </form>
        </>
      ) : (
        <Heading title={t('forgot.sentTitle')} text={t('forgot.sent', { email: sentTo })} focus />
      )}
      <p className="text-sm text-center">
        <Link href={accountPage('/login', returnTo)} className="underline">
          {t('forgot.back')}
        </Link>
      </p>
    </>
  );
}

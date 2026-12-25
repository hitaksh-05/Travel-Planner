'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError, Loading } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { api } from '@/lib/client/api';
import { tellOtherTabs } from '@/lib/client/session';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { accountPage } from '@/lib/domain/pages';
import { Heading } from './AccountPage';
import { useEmailedLink } from './useEmailedLink';

/* Links here are plain ones: a full page load ends this page's rule of sending no referrer. */

export function ResetPasswordForm() {
  const t = useTranslations('account');
  const link = useEmailedLink();
  const [done, setDone] = useState(false);
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const password = values.get('password');
    if (password !== values.get('repeat')) throw new FieldProblem({ repeat: t('fields.mismatch') });
    await api('POST', '/api/auth/reset-password', { token: link?.token, password });
    setDone(true);
    // Every device is logged out now, this one too.
    tellOtherTabs('changed');
  });

  if (!link) return <Loading />;
  if (done) {
    return (
      <>
        <Heading title={t('reset.doneTitle')} text={t('reset.done')} focus />
        <a href={accountPage('/login', link.returnTo)} className={buttonClass('primary', 'w-full')}>
          {t('reset.logIn')}
        </a>
      </>
    );
  }
  const askAgain = (
    <p className="text-sm text-center">
      <a href={accountPage('/forgot-password', link.returnTo)} className="underline">
        {t('reset.again')}
      </a>
    </p>
  );
  if (!link.token) {
    return (
      <>
        <Heading title={t('link.missingTitle')} text={t('link.missing')} />
        {askAgain}
      </>
    );
  }
  return (
    <>
      <Heading title={t('reset.title')} text={t('reset.text')} />
      <form method="post" onSubmit={onSubmit} className="space-y-5">
        <FormError>{error}</FormError>
        <TextField
          label={t('fields.newPassword')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          hint={t('fields.passwordHint')}
          error={fields.password}
        />
        <TextField
          label={t('fields.repeat')}
          name="repeat"
          type="password"
          autoComplete="new-password"
          required
          error={fields.repeat}
        />
        <Button type="submit" busy={busy} className="w-full">
          {busy ? t('reset.busy') : t('reset.submit')}
        </Button>
      </form>
      {askAgain}
    </>
  );
}

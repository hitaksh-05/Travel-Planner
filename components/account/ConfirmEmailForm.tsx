'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError, Loading } from '@/components/ui/Feedback';
import { api } from '@/lib/client/api';
import { tellOtherTabs } from '@/lib/client/session';
import { useForm } from '@/lib/client/useForm';
import { accountPage, HOME_PAGE } from '@/lib/domain/pages';
import { Heading } from './AccountPage';
import { useEmailedLink } from './useEmailedLink';

/** For the address someone signed up with, and for a new one. Works in any browser, logged in or not. */
export function ConfirmEmailForm() {
  const t = useTranslations('account');
  const link = useEmailedLink();
  const [done, setDone] = useState(false);
  const { onSubmit, busy, error } = useForm(async () => {
    await api('POST', '/api/auth/verify-email', { token: link?.token });
    setDone(true);
    tellOtherTabs('changed');
  });

  if (!link) return <Loading />;
  const next = link.returnTo ?? HOME_PAGE;
  if (done) {
    return (
      <>
        <Heading title={t('confirm.doneTitle')} text={t('confirm.done')} focus />
        <a href={next} className={buttonClass('primary', 'w-full')}>
          {t('confirm.continue')}
        </a>
      </>
    );
  }
  const askAgain = (
    <p className="text-sm text-center">
      <a href={accountPage('/login', link.returnTo)} className="underline">
        {t('confirm.again')}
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
      <Heading title={t('confirm.title')} text={t('confirm.text')} />
      <form method="post" onSubmit={onSubmit} className="space-y-5">
        <FormError>{error}</FormError>
        <Button type="submit" busy={busy} className="w-full">
          {busy ? t('confirm.busy') : t('confirm.submit')}
        </Button>
      </form>
      {error && askAgain}
    </>
  );
}

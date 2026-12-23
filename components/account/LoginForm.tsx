'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { api } from '@/lib/client/api';
import { goTo } from '@/lib/client/navigate';
import { tellOtherTabs } from '@/lib/client/session';
import { useForm } from '@/lib/client/useForm';
import { accountPage, HOME_PAGE } from '@/lib/domain/pages';
import { Heading } from './AccountPage';
import { useLeaveWhenLoggedIn } from './useLeaveWhenLoggedIn';

/** `returnTo` is checked already. */
export function LoginForm({ returnTo }: { returnTo: string | null }) {
  const t = useTranslations('account');
  const next = returnTo ?? HOME_PAGE;
  useLeaveWhenLoggedIn(next);
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    await api('POST', '/api/auth/sign-in/email', { email: values.get('email'), password: values.get('password') });
    tellOtherTabs('changed');
    goTo(next);
    return 'leaving';
  });

  return (
    <>
      <Heading title={t('login.title')} text={t('login.text')} />
      {/* `post`, so that a press before the page is ready cannot put the password in the address. */}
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
        <TextField
          label={t('fields.password')}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={fields.password}
        />
        <p className="text-sm text-right">
          <Link href={accountPage('/forgot-password', returnTo)} className="underline">
            {t('login.forgot')}
          </Link>
        </p>
        <Button type="submit" busy={busy} className="w-full">
          {busy ? t('login.busy') : t('login.submit')}
          {!busy && <ArrowRight className="w-4 h-4" aria-hidden />}
        </Button>
      </form>
      <p className="text-sm text-center">
        {t('login.noAccount')}{' '}
        <Link href={accountPage('/signup', returnTo)} className="font-semibold underline text-[var(--soft-sand)]">
          {t('login.signUp')}
        </Link>
      </p>
    </>
  );
}

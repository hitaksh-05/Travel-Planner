'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { api } from '@/lib/client/api';
import { goTo } from '@/lib/client/navigate';
import { tellOtherTabs } from '@/lib/client/session';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { accountPage, HOME_PAGE } from '@/lib/domain/pages';
import type { Me } from '@/lib/domain/types';
import { Heading } from './AccountPage';
import { useLeaveWhenLoggedIn } from './useLeaveWhenLoggedIn';

/** `returnTo` is checked already. The confirmation email leads there too. */
export function SignupForm({ returnTo }: { returnTo: string | null }) {
  const t = useTranslations('account');
  const next = returnTo ?? HOME_PAGE;
  const [step, setStep] = useState<'form' | 'sent' | 'unsent'>('form');
  useLeaveWhenLoggedIn(next, step === 'form');
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const password = values.get('password');
    if (password !== values.get('repeat')) throw new FieldProblem({ repeat: t('fields.mismatch') });
    const { emailSent } = await api<{ me: Me; emailSent: boolean }>('POST', '/api/auth/sign-up/email', {
      name: values.get('name'),
      email: values.get('email'),
      password,
      returnTo: returnTo ?? undefined,
    });
    setStep(emailSent ? 'sent' : 'unsent');
    tellOtherTabs('changed');
    if (emailSent) goTo(next);
    return 'leaving';
  });

  if (step === 'unsent') {
    return (
      <>
        <Heading title={t('signup.unsentTitle')} text={t('signup.unsent')} focus />
        <Button className="w-full" onClick={() => goTo(next)}>
          {t('signup.continue')}
        </Button>
      </>
    );
  }
  return (
    <>
      <Heading title={t('signup.title')} text={t('signup.text')} />
      <form method="post" onSubmit={onSubmit} className="space-y-5">
        <FormError>{error}</FormError>
        <TextField label={t('fields.name')} name="name" autoComplete="name" maxLength={200} required error={fields.name} />
        <TextField
          label={t('fields.email')}
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t('fields.emailExample')}
          required
          error={fields.email}
        />
        <TextField
          label={t('fields.password')}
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
          {busy ? t('signup.busy') : t('signup.submit')}
          {!busy && <ArrowRight className="w-4 h-4" aria-hidden />}
        </Button>
        <p className="text-xs">{t.rich('signup.agree', { terms: legalLink('/terms'), privacy: legalLink('/privacy') })}</p>
      </form>
      <p className="text-sm text-center">
        {t('signup.haveAccount')}{' '}
        <Link href={accountPage('/login', returnTo)} className="font-semibold underline text-[var(--soft-sand)]">
          {t('signup.logIn')}
        </Link>
      </p>
    </>
  );
}

/** In a new tab, so that a half-filled form is not lost. */
const legalLink = (href: string) =>
  function LegalLink(text: ReactNode) {
    return (
      <a href={href} target="_blank" className="underline">
        {text}
      </a>
    );
  };

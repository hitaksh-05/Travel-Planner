import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { ForgotPasswordForm } from '@/components/account/ForgotPasswordForm';
import { LAKE } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import account from '@/messages/en.account.json';
import { AccountTexts } from '@/components/texts/AccountTexts';

export const metadata: Metadata = { title: account.account.forgot.pageTitle };

export default async function Page({ searchParams }: PageProps<'/forgot-password'>) {
  const { returnTo } = await searchParams;
  return (
    <AccountTexts>
    <AccountPage picture={LAKE} aside={<LoginAside />}>
      <ForgotPasswordForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
    </AccountTexts>
  );
}

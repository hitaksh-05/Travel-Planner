import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { ForgotPasswordForm } from '@/components/account/ForgotPasswordForm';
import { LAKE } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.account.forgot.pageTitle };

export default async function Page({ searchParams }: PageProps<'/forgot-password'>) {
  const { returnTo } = await searchParams;
  return (
    <AccountPage picture={LAKE} aside={<LoginAside />}>
      <ForgotPasswordForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
  );
}

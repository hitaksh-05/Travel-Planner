import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { SignupAside } from '@/components/account/asides';
import { SignupForm } from '@/components/account/SignupForm';
import { COAST } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.account.signup.pageTitle };

export default async function Page({ searchParams }: PageProps<'/signup'>) {
  const { returnTo } = await searchParams;
  return (
    <AccountPage picture={COAST} aside={<SignupAside />}>
      <SignupForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
  );
}

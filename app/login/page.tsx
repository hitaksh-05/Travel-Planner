import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { LoginForm } from '@/components/account/LoginForm';
import { LAKE } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.account.login.pageTitle };

export default async function Page({ searchParams }: PageProps<'/login'>) {
  const { returnTo } = await searchParams;
  return (
    <AccountPage picture={LAKE} aside={<LoginAside />}>
      <LoginForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
  );
}

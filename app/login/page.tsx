import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { LoginForm } from '@/components/account/LoginForm';
import { LAKE } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import account from '@/messages/en.account.json';
import { AccountTexts } from '@/components/texts/AccountTexts';

export const metadata: Metadata = { title: account.account.login.pageTitle };

export default async function Page({ searchParams }: PageProps<'/login'>) {
  const { returnTo } = await searchParams;
  return (
    <AccountTexts>
    <AccountPage picture={LAKE} aside={<LoginAside />}>
      <LoginForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
    </AccountTexts>
  );
}

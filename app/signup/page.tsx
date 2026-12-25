import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { SignupAside } from '@/components/account/asides';
import { SignupForm } from '@/components/account/SignupForm';
import { COAST } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const account = await loadTexts(await getLocale(), 'account');
  return { title: account.account.signup.pageTitle };
}

export default async function Page({ searchParams }: PageProps<'/signup'>) {
  const { returnTo } = await searchParams;
  return (
    <Texts of={['account']}>
      <AccountPage picture={COAST} aside={<SignupAside />} languages>
      <SignupForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
    </Texts>
  );
}

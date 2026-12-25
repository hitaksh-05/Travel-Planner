import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { ForgotPasswordForm } from '@/components/account/ForgotPasswordForm';
import { LAKE } from '@/components/account/pictures';
import { safeReturnTo } from '@/lib/domain/returnTo';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const account = await loadTexts(await getLocale(), 'account');
  return { title: account.account.forgot.pageTitle };
}

export default async function Page({ searchParams }: PageProps<'/forgot-password'>) {
  const { returnTo } = await searchParams;
  return (
    <Texts of={['account']}>
      <AccountPage picture={LAKE} aside={<LoginAside />} languages>
      <ForgotPasswordForm returnTo={safeReturnTo([returnTo].flat()[0])} />
    </AccountPage>
    </Texts>
  );
}

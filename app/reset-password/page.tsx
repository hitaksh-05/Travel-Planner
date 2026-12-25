import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { ResetPasswordForm } from '@/components/account/ResetPasswordForm';
import { LAKE } from '@/components/account/pictures';
import account from '@/messages/en.account.json';
import { Texts } from '@/components/texts/Texts';

export const metadata: Metadata = {
  title: account.account.reset.pageTitle,
  // The address holds a secret. next.config.ts says the same in a header, which counts from the first byte.
  referrer: 'no-referrer',
  robots: { index: false },
};

export default function Page() {
  return (
    <Texts of={['account']}>
      <AccountPage picture={LAKE} aside={<LoginAside />}>
      <ResetPasswordForm />
    </AccountPage>
    </Texts>
  );
}

import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { ConfirmEmailForm } from '@/components/account/ConfirmEmailForm';
import { LAKE } from '@/components/account/pictures';
import en from '@/messages/en.json';

export const metadata: Metadata = {
  title: en.account.confirm.pageTitle,
  // The address holds a secret. next.config.ts says the same in a header, which counts from the first byte.
  referrer: 'no-referrer',
  robots: { index: false },
};

export default function Page() {
  return (
    <AccountPage picture={LAKE} aside={<LoginAside />}>
      <ConfirmEmailForm />
    </AccountPage>
  );
}

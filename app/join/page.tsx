import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { Join } from '@/components/account/Join';
import { LAKE } from '@/components/account/pictures';

export const metadata: Metadata = {
  title: 'Join a trip',
  // The address holds a secret. next.config.ts says the same in a header, which counts from the first byte.
  referrer: 'no-referrer',
  robots: { index: false },
};

export default function Page() {
  return (
    <AccountPage picture={LAKE} aside={<LoginAside />}>
      <Join />
    </AccountPage>
  );
}

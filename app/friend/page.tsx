import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { LoginAside } from '@/components/account/asides';
import { FriendRequest } from '@/components/account/FriendRequest';
import { LAKE } from '@/components/account/pictures';
import { Texts } from '@/components/texts/Texts';

export const metadata: Metadata = {
  title: 'Add a friend',
  // The address holds a secret. next.config.ts says the same in a header, which counts from the first byte.
  referrer: 'no-referrer',
  robots: { index: false },
};

export default function Page() {
  return (
    <Texts of={['account']}>
      <AccountPage picture={LAKE} aside={<LoginAside />}>
        <FriendRequest />
      </AccountPage>
    </Texts>
  );
}

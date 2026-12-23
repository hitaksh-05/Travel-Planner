import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Profile } from '@/components/profile/Profile';
import { Loading } from '@/components/ui/Feedback';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.profile.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Profile />
    </Suspense>
  );
}

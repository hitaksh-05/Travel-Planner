import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Profile } from '@/components/profile/Profile';
import { Loading } from '@/components/ui/Feedback';
import profile from '@/messages/en.profile.json';
import { ProfileTexts } from '@/components/texts/ProfileTexts';

export const metadata: Metadata = { title: profile.profile.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ProfileTexts><Profile /></ProfileTexts>
    </Suspense>
  );
}

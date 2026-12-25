import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Profile } from '@/components/profile/Profile';
import { Loading } from '@/components/ui/Feedback';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const profile = await loadTexts(await getLocale(), 'profile');
  return { title: profile.profile.pageTitle };
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Texts of={['profile', 'explore', 'catalogue']}><Profile /></Texts>
    </Suspense>
  );
}

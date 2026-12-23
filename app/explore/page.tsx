import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Explore } from '@/components/catalogue/Explore';
import { Loading } from '@/components/ui/Feedback';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.explore.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Explore />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewTrip } from '@/components/trips/NewTrip';
import { Loading } from '@/components/ui/Feedback';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.newTrip.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <NewTrip />
    </Suspense>
  );
}

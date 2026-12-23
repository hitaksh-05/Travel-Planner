import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TripList } from '@/components/trips/TripList';
import { Loading } from '@/components/ui/Feedback';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.trips.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <TripList />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewTrip } from '@/components/trips/NewTrip';
import { Loading } from '@/components/ui/Feedback';
import trips from '@/messages/en.trips.json';
import { TripsTexts } from '@/components/texts/TripsTexts';

export const metadata: Metadata = { title: trips.newTrip.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <TripsTexts><NewTrip /></TripsTexts>
    </Suspense>
  );
}

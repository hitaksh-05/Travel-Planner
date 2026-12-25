import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TripList } from '@/components/trips/TripList';
import { Loading } from '@/components/ui/Feedback';
import trips from '@/messages/en.trips.json';
import { TripsTexts } from '@/components/texts/TripsTexts';

export const metadata: Metadata = { title: trips.trips.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <TripsTexts><TripList /></TripsTexts>
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ItineraryList } from '@/components/catalogue/ItineraryList';
import { Loading } from '@/components/ui/Feedback';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.itineraries.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ItineraryList />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TripList } from '@/components/trips/TripList';
import { Loading } from '@/components/ui/Feedback';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const trips = await loadTexts(await getLocale(), 'trips');
  return { title: trips.trips.pageTitle };
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Texts of={['trips']}><TripList /></Texts>
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewTrip } from '@/components/trips/NewTrip';
import { Loading } from '@/components/ui/Feedback';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const trips = await loadTexts(await getLocale(), 'trips');
  return { title: trips.newTrip.pageTitle };
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Texts of={['trips']}><NewTrip /></Texts>
    </Suspense>
  );
}

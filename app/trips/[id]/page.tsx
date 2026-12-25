import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TripPage } from '@/components/trip/TripPage';
import { Loading } from '@/components/ui/Feedback';
import { hasAssistant } from '@/lib/server/assistant/provider';
import { partners } from '@/lib/server/partners';
import trip from '@/messages/en.trip.json';
import { TripTexts } from '@/components/texts/TripTexts';
import { TripsTexts } from '@/components/texts/TripsTexts';
import { CatalogueTexts } from '@/components/texts/CatalogueTexts';

export const metadata: Metadata = { title: trip.trip.pageTitle };

export default async function Page({ params }: PageProps<'/trips/[id]'>) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <TripTexts><TripsTexts><CatalogueTexts><TripPage key={id} id={id} assistant={hasAssistant()} partners={partners()} /></CatalogueTexts></TripsTexts></TripTexts>
    </Suspense>
  );
}

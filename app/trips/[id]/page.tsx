import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TripPage } from '@/components/trip/TripPage';
import { Loading } from '@/components/ui/Feedback';
import { hasAssistant } from '@/lib/server/assistant/provider';
import { partners } from '@/lib/server/partners';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const trip = await loadTexts(await getLocale(), 'trip');
  return { title: trip.trip.pageTitle };
}

export default async function Page({ params }: PageProps<'/trips/[id]'>) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <Texts of={['trips', 'catalogue', 'trip', 'budget', 'check', 'group', 'assistant']}><TripPage key={id} id={id} assistant={hasAssistant()} partners={partners()} /></Texts>
    </Suspense>
  );
}

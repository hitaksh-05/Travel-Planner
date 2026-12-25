import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TripPage } from '@/components/trip/TripPage';
import { Loading } from '@/components/ui/Feedback';
import { hasAssistant } from '@/lib/server/assistant/provider';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.trip.pageTitle };

export default async function Page({ params }: PageProps<'/trips/[id]'>) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <TripPage key={id} id={id} assistant={hasAssistant()} />
    </Suspense>
  );
}

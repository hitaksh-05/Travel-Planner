import type { Metadata } from 'next';
import { ItineraryPage } from '@/components/catalogue/ItineraryPage';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.itineraries.pageTitle };

export default async function Page({ params }: PageProps<'/itineraries/[id]'>) {
  const { id } = await params;
  return <ItineraryPage key={id} itineraryKey={id} />;
}

import type { Metadata } from 'next';
import { ItineraryPage } from '@/components/catalogue/ItineraryPage';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const explore = await loadTexts(await getLocale(), 'explore');
  return { title: explore.itineraries.pageTitle };
}

export default async function Page({ params }: PageProps<'/itineraries/[id]'>) {
  const { id } = await params;
  return <Texts of={['explore', 'catalogue']}><ItineraryPage key={id} itineraryKey={id} /></Texts>;
}

import type { Metadata } from 'next';
import { ItineraryPage } from '@/components/catalogue/ItineraryPage';
import explore from '@/messages/en.explore.json';
import { ExploreTexts } from '@/components/texts/ExploreTexts';
import { CatalogueTexts } from '@/components/texts/CatalogueTexts';

export const metadata: Metadata = { title: explore.itineraries.pageTitle };

export default async function Page({ params }: PageProps<'/itineraries/[id]'>) {
  const { id } = await params;
  return <ExploreTexts><CatalogueTexts><ItineraryPage key={id} itineraryKey={id} /></CatalogueTexts></ExploreTexts>;
}

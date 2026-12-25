import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ItineraryList } from '@/components/catalogue/ItineraryList';
import { Loading } from '@/components/ui/Feedback';
import explore from '@/messages/en.explore.json';
import { ExploreTexts } from '@/components/texts/ExploreTexts';
import { CatalogueTexts } from '@/components/texts/CatalogueTexts';

export const metadata: Metadata = { title: explore.itineraries.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ExploreTexts><CatalogueTexts><ItineraryList /></CatalogueTexts></ExploreTexts>
    </Suspense>
  );
}

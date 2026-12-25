import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Explore } from '@/components/catalogue/Explore';
import { Loading } from '@/components/ui/Feedback';
import explore from '@/messages/en.explore.json';
import { ExploreTexts } from '@/components/texts/ExploreTexts';
import { CatalogueTexts } from '@/components/texts/CatalogueTexts';

export const metadata: Metadata = { title: explore.explore.pageTitle };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ExploreTexts><CatalogueTexts><Explore /></CatalogueTexts></ExploreTexts>
    </Suspense>
  );
}

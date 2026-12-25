import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ItineraryList } from '@/components/catalogue/ItineraryList';
import { Loading } from '@/components/ui/Feedback';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const explore = await loadTexts(await getLocale(), 'explore');
  return { title: explore.itineraries.pageTitle };
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Texts of={['explore', 'catalogue']}><ItineraryList /></Texts>
    </Suspense>
  );
}

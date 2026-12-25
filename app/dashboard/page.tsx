import type { Metadata } from 'next';
import { Dashboard } from '@/components/trips/Dashboard';
import trips from '@/messages/en.trips.json';
import { TripsTexts } from '@/components/texts/TripsTexts';
import { CatalogueTexts } from '@/components/texts/CatalogueTexts';

export const metadata: Metadata = { title: trips.dashboard.pageTitle };

export default function Page() {
  return <TripsTexts><CatalogueTexts><Dashboard /></CatalogueTexts></TripsTexts>;
}

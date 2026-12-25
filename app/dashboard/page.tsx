import type { Metadata } from 'next';
import { Dashboard } from '@/components/trips/Dashboard';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

export async function generateMetadata(): Promise<Metadata> {
  const trips = await loadTexts(await getLocale(), 'trips');
  return { title: trips.dashboard.pageTitle };
}

export default function Page() {
  return <Texts of={['trips', 'catalogue']}><Dashboard /></Texts>;
}

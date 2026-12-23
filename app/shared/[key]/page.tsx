import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { SharedTripView } from '@/components/SharedTripView';
import { formatDate } from '@/lib/client/format';
import type { SharedTrip } from '@/lib/domain/types';
import { AppError } from '@/lib/server/errors';
import { getSharedTrip } from '@/lib/server/sharing/service';
import en from '@/messages/en.json';

interface Props {
  params: Promise<{ key: string }>;
}

/** For previews of trips without any picture of their own. */
const DEFAULT_IMAGE =
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80';

/** Read once per request, for the page and its metadata. Never stored, so unpublishing works at once. */
const loadTrip = cache(async (key: string): Promise<SharedTrip> => {
  await connection();
  try {
    return await getSharedTrip(key);
  } catch (error) {
    if (error instanceof AppError && error.code === 'NOT_FOUND') notFound();
    throw error;
  }
});

/** What chat apps show for a link. Search engines are asked not to list it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const trip = await loadTrip((await params).key);
  const { title } = trip;
  const route = trip.stops.map(({ city }) => city.name).join(' → ');
  const dates = `${formatDate(trip.startDate, 'date')} – ${formatDate(trip.endDate, 'date')}`;
  const description = [route, dates].filter(Boolean).join(' · ');
  const cityImage = trip.stops.find(({ city }) => city.imageUrl)?.city.imageUrl;
  const images = [trip.coverUrl ?? cityImage ?? DEFAULT_IMAGE];
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, images, siteName: en.sharedTrip.site, type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export default async function SharedTripPage({ params }: Props) {
  return <SharedTripView trip={await loadTrip((await params).key)} />;
}

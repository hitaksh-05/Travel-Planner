import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';
import { SharedTripView } from '@/components/SharedTripView';
import { formatsFor } from '@/lib/client/format';
import type { SharedTrip } from '@/lib/domain/types';
import { AppError } from '@/lib/server/errors';
import { clientNetwork } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rateLimit';
import { getSharedTrip } from '@/lib/server/sharing/service';
import { loadTexts } from '@/lib/server/texts';
import { Texts } from '@/components/texts/Texts';

interface Props {
  params: Promise<{ key: string }>;
}

/** For previews of trips without any picture of their own. */
const DEFAULT_IMAGE =
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80';

/** Per network address. Plenty for an office or school that opens the same link together. */
const LIMIT = { max: 60, windowSec: 60 };

/**
 * Read once per request, for the page and its metadata. Never stored, so
 * unpublishing works at once. Null after too many visits: a page cannot answer
 * with status 429, so it says so instead.
 */
const loadTrip = cache(async (key: string): Promise<SharedTrip | null> => {
  await connection();
  try {
    await rateLimit('shared-page', clientNetwork(await headers()), LIMIT);
    return await getSharedTrip(key);
  } catch (error) {
    if (error instanceof AppError && error.code === 'RATE_LIMITED') return null;
    if (error instanceof AppError && error.code === 'NOT_FOUND') notFound();
    throw error;
  }
});

/** What chat apps show for a link. Search engines are asked not to list it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const trip = await loadTrip((await params).key);
  const robots = { index: false, follow: false };
  const locale = await getLocale();
  const common = await loadTexts(locale, 'common');
  if (!trip) return { title: common.sharedLimit.title, robots };
  const { formatDate } = formatsFor(locale);
  const { title } = trip;
  const route = trip.stops.map(({ city }) => city.name).join(' → ');
  const dates = `${formatDate(trip.startDate, 'date')} – ${formatDate(trip.endDate, 'date')}`;
  const description = [route, dates].filter(Boolean).join(' · ');
  // There is no room for a credit there, so no picture that needs one.
  const cityImage = trip.stops.find(({ city }) => city.imageUrl && !city.imageCredit)?.city.imageUrl;
  const images = [trip.coverUrl ?? cityImage ?? DEFAULT_IMAGE];
  return {
    title,
    description,
    robots,
    openGraph: { title, description, images, siteName: common.site.name, type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export default async function SharedTripPage({ params }: Props) {
  const { key } = await params;
  const trip = await loadTrip(key);
  if (trip) return (
      <Texts of={['shared']}>
      <SharedTripView trip={trip} shareKey={key} />
      </Texts>
    );
  const { sharedLimit } = await loadTexts(await getLocale(), 'common');
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-3xl font-bold text-[var(--deep-forest)]">{sharedLimit.title}</h1>
      <p className="max-w-md text-[var(--text-secondary)]">{sharedLimit.text}</p>
    </div>
  );
}

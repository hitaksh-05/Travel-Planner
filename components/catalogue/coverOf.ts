import type { CitySummary } from '@/lib/domain/types';

type Image = Pick<CitySummary, 'imageUrl' | 'imageCredit'>;

/** The picture of a trip: its own, which needs no credit from us, or that of the first city that has one. */
export function coverOf(coverUrl: string | null, cities: Image[]): Image {
  if (coverUrl) return { imageUrl: coverUrl, imageCredit: null };
  return cities.find(({ imageUrl }) => imageUrl) ?? { imageUrl: null, imageCredit: null };
}

import type { Wish } from '@/lib/domain/fair';
import type { Visitor } from '../places/service';

/** How many places are looked at for the wishes. */
export const PLACES_LOOKED_AT = 12;

export async function matchWishes(
  _places: { key: string; lat: number; lng: number }[],
  _wishes: Wish[],
  _visitor: Visitor,
): Promise<Map<string, number>> {
  return new Map();
}

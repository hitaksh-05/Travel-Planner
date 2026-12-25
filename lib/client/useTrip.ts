import type { TripView } from '@/lib/domain/types';
import { useGet } from './queries';
import { tripKey } from './queryClient';

/** Where the server has a trip. */
export const tripPath = (id: string) => `/api/v1/trips/${encodeURIComponent(id)}`;

const isShared = (trip?: TripView) => trip !== undefined && trip.memberCount > 1;

/** A trip as the server last sent it. `useTripEdit().show` adds what is still being saved. */
export function useTrip(id: string): { trip: TripView | undefined; error: Error | null; loading: boolean; retry(): void } {
  const { data: trip, ...rest } = useGet<TripView>(tripKey(id), tripPath(id), isShared);
  return { trip, ...rest };
}

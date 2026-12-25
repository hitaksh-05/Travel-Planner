import { useQueryClient } from '@tanstack/react-query';
import type { TripView } from '@/lib/domain/types';
import { ApiError } from './api';
import { useGet, useSend, type Live, type Loaded } from './queries';
import { queryKeys, tripKey } from './queryClient';
import { tripPath } from './useTrip';

export interface TripPart<T> {
  loaded: Loaded<T>;
  /** Sends a change to something below it and shows the answer. Throws what the server refused. */
  change<Answer = T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, read?: (answer: Answer) => T | null): Promise<Answer>;
  /** Loads it again. */
  reload(): void;
}

/** What belongs to a trip but not to its plan, such as its members. The trip's version does not count for it. */
export function useTripPart<T>(trip: TripView, name: string, isLive: Live): TripPart<T> {
  const client = useQueryClient();
  const send = useSend();
  const key = [...queryKeys.trips, name, trip.id];
  const loaded = useGet<T>(key, `${tripPath(trip.id)}/${name}`, isLive ? () => isLive : undefined);
  return {
    loaded,
    change: async (method, path, body, read = (answer) => answer as unknown as T | null) => {
      try {
        const answer = await send<Parameters<typeof read>[0]>(method, tripPath(trip.id) + path, body);
        const data = read(answer);
        if (data !== null) {
          // An answer from before this change would undo it on screen.
          await client.cancelQueries({ queryKey: key });
          client.setQueryData(key, data);
        }
        return answer;
      } catch (error) {
        // Perhaps this person's role is another one now, or someone else has removed the thing.
        if (error instanceof ApiError && (error.code === 'FORBIDDEN' || error.code === 'NOT_FOUND')) {
          void client.invalidateQueries({ queryKey: key });
          void client.invalidateQueries({ queryKey: tripKey(trip.id) });
        }
        throw error;
      }
    },
    reload: () => void client.invalidateQueries({ queryKey: key }),
  };
}

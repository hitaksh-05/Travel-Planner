import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';
import { forgetSaved } from './offline';

/** Where query results are kept. To load all trips again: `invalidateQueries({ queryKey: queryKeys.trips })`. */
export const queryKeys = {
  me: ['me'],
  trips: ['trips'],
  cities: ['cities'],
  itineraries: ['itineraries'],
  /** Lists for admins, which show more than the public ones. */
  admin: ['admin'],
} as const;

/** One trip with everything in it. Below `trips`, so that loading all trips again includes it. */
export const tripKey = (id: string) => [...queryKeys.trips, 'one', id];

/** Trying again helps against lost connections and passing faults, never against a refusal. */
function mayRetry(failures: number, error: Error): boolean {
  const refused = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !refused && failures < 2;
}

export function createQueryClient(): QueryClient {
  // The session ended, whichever request finds out first.
  const onError = (error: Error) => {
    if (!(error instanceof ApiError && error.code === 'LOGIN_REQUIRED')) return;
    forgetSaved();
    client.setQueryData(queryKeys.me, null);
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // Without a connection, fail and say so instead of waiting silently.
      queries: { networkMode: 'always', retry: mayRetry, retryDelay: 500, staleTime: 30_000 },
      mutations: { networkMode: 'always' },
    },
  });
  return client;
}

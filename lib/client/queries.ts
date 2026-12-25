import { useMutation, useMutationState, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useStatus } from '@/components/ui/Status';
import { accountPage } from '@/lib/domain/pages';
import type { Activity, City, CityPlaces, CostLevel, ItineraryDetail, ItinerarySummary, Me, PlacesStatus, TripSummary } from '@/lib/domain/types';
import { api, ApiError } from './api';
import { errorText } from './errorText';
import { claim, forgetSaved, keepOnly } from './offline';
import { currentPage, goTo } from './navigate';
import { queryKeys } from './queryClient';
import { tellOtherTabs } from './session';

/** What a screen needs of a request. */
export interface Loaded<T> {
  data: T | undefined;
  /** Set only when there is nothing to show instead. */
  error: Error | null;
  loading: boolean;
  retry(): void;
}

/** `updating`: the data is from before the last change of filters, and the new one is on its way. */
export interface LoadedList<T> extends Loaded<T> {
  updating: boolean;
}

/** How often what others can change is loaded again, while its page is seen. */
const LIVE_MS = 30_000;
const SLOW_MS = 120_000;

/** `calm` slows down once a load brings nothing new, until something changes again. `slow` is slow always. */
export type Live = boolean | 'calm' | 'slow';

/** For each query: what it last had, and the load that brought it. Unchanged data stays the same object. */
const news = new WeakMap<object, { data: unknown; load: number }>();

function interval(query: object, { data, dataUpdateCount: load }: { data?: unknown; dataUpdateCount: number }, live: Live) {
  if (live !== 'calm') return live === 'slow' ? SLOW_MS : live && LIVE_MS;
  const last = news.get(query);
  if (!last || last.data !== data) news.set(query, { data, load });
  else if (load > last.load) return SLOW_MS;
  return LIVE_MS;
}

/** When the request behind the last answer of each path was sent. */
const askedAt = new Map<string, number>();

const isGone = (error: Error | null) => error instanceof ApiError && error.code === 'NOT_FOUND';

/**
 * `isLive` says whether others may be changing it, so that it is loaded again now
 * and then, and always on coming back to the page.
 */
export function useGet<T>(queryKey: QueryKey, path: string, isLive?: (data: T | undefined) => Live): Loaded<T> {
  const result = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const at = Date.now();
      const answer = await api<T>('GET', path, undefined, signal);
      askedAt.set(path, at);
      return answer;
    },
    ...(isLive && {
      refetchInterval: (query: { state: { data?: T; dataUpdateCount: number; error: Error | null } }) =>
        !isGone(query.state.error) && interval(query, query.state, isLive(query.state.data)),
      refetchOnWindowFocus: 'always' as const,
    }),
  });
  const { error, isFetching, refetch } = result;
  // Deleted, or closed to this person: then what was loaded before must go too.
  const gone = isGone(error);
  const data = gone ? undefined : result.data;
  const loading = data === undefined && isFetching && !gone;
  return { data, error: data === undefined && !loading ? error : null, loading, retry: () => void refetch() };
}

/** The logged-in person: undefined until known, null when logged out. */
export function useMe(): { me: Me | null | undefined; error: Error | null; retry(): void } {
  const { data, error, refetch } = useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      try {
        const me = await api<Me>('GET', '/api/v1/me', undefined, signal);
        claim(me.id);
        return me;
      } catch (failure) {
        if (!(failure instanceof ApiError && failure.code === 'LOGIN_REQUIRED')) throw failure;
        forgetSaved();
        return null;
      }
    },
  });
  return { me: data, error: data === undefined ? error : null, retry: () => void refetch() };
}

/** Puts changed details of the person on every page, also in other tabs. */
export function useSetMe(): (me: Me) => Promise<void> {
  const client = useQueryClient();
  return async (me) => {
    // An answer from before the change would undo it.
    await client.cancelQueries({ queryKey: queryKeys.me });
    client.setQueryData(queryKeys.me, me);
    tellOtherTabs('changed');
  };
}

type Filters = Record<string, string | number | undefined>;

/**
 * A list with a search text. It asks once typing pauses. Until the answer is
 * there it gives the last results that matched what was asked, never those of a
 * search in between. Empty filters are left out.
 */
function useList<T>(name: readonly string[], path: string, { q, ...filters }: Filters): LoadedList<T[]> {
  const typed = String(q ?? '').trim();
  const settled = useSettled(typed);
  const used = Object.entries({ q: settled, ...filters }).flatMap(([key, value]) =>
    value === undefined || value === '' ? [] : [[key, String(value)]],
  );
  const query = new URLSearchParams(used).toString();
  const list = useGet<T[]>([...name, query], query ? `${path}?${query}` : path);
  return useKept(typed === settled ? list : { ...list, data: undefined, error: null, loading: true });
}

/** Gives the last data while new data is loading. A failure is shown instead of it. */
export function useKept<T>(loaded: Loaded<T>): LoadedList<T> {
  const { data, error } = loaded;
  const [last, setLast] = useState<T>();
  if (data !== undefined && data !== last) setLast(data);
  if (data !== undefined || error || last === undefined) return { ...loaded, updating: false };
  return { ...loaded, data: last, loading: false, updating: true };
}

/** What was typed, once typing pauses. */
export function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 250);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

/** The person's own trips, soonest first. */
export function useTrips(q?: string): LoadedList<TripSummary[]> {
  const list = useList<TripSummary>(queryKeys.trips, '/api/v1/trips', { q });
  const { me } = useMe();
  // The full list says which trips are still the person's, so copies of others go.
  const all = !q?.trim() && !list.updating ? list.data : undefined;
  useEffect(() => {
    // A list from memory can be older than a copy, so only copies from before it was asked for go.
    if (me && all) keepOnly(me.id, all.map(({ id }) => id), askedAt.get('/api/v1/trips'));
  }, [me, all]);
  return list;
}

export const useCities = (filters: { q?: string; region?: string; costLevel?: CostLevel } = {}): LoadedList<City[]> =>
  useList(queryKeys.cities, '/api/v1/cities', filters);

export const useItineraries = (
  filters: { q?: string; region?: string; style?: string; maxDays?: number } = {},
): LoadedList<ItinerarySummary[]> => useList(queryKeys.itineraries, '/api/v1/itineraries', filters);

export const useCity = (key: string): Loaded<City> =>
  useGet([...queryKeys.cities, 'one', key], `/api/v1/cities/${encodeURIComponent(key)}`);

/** The cities that the person has saved. Loads again when another one is stored, and shows the last list until then. */
export function useSavedCities(): LoadedList<City[]> {
  const { me } = useMe();
  return useKept(useGet([...queryKeys.cities, 'saved', me?.savedCityKeys], '/api/v1/me/saved-cities'));
}

export const useCityActivities = (key: string): Loaded<Activity[]> =>
  useGet([...queryKeys.cities, 'activities', key], `/api/v1/cities/${encodeURIComponent(key)}/activities`);

const placesKey = (key: string) => [...queryKeys.cities, 'places', key];

/**
 * What there is to do in a city. It gives what is saved at once. For someone who
 * is logged in, the server also looks for places, which can take some seconds:
 * `looking` until then. Undefined for visitors, who only get what is saved.
 */
export function useCityPlaces(key: string): Loaded<Activity[]> & { status: PlacesStatus | 'looking' | undefined } {
  const { me } = useMe();
  const saved = useCityActivities(key);
  const found = useQuery({
    queryKey: placesKey(key),
    queryFn: ({ signal }) => api<CityPlaces>('POST', `/api/v1/cities/${encodeURIComponent(key)}/places`, undefined, signal),
    enabled: Boolean(me),
    // The list must not change under someone who is choosing.
    staleTime: ({ state }) => (state.data?.status === 'unconfirmed' ? 0 : 5 * 60_000),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  if (found.data) return { ...saved, data: found.data.activities, error: null, loading: false, status: found.data.status };
  const waiting = found.error ? 'unavailable' : 'looking';
  return { ...saved, status: me === null ? undefined : waiting };
}

/** The city with the picture that was found when its places were opened, if one was. */
export function useFoundCity(city: City): City {
  const { data } = useQuery<CityPlaces>({ queryKey: placesKey(city.key), enabled: false });
  return city.imageUrl || !data ? city : { ...city, imageUrl: data.city.imageUrl, imageCredit: data.city.imageCredit };
}

export const useItinerary = (key: string): Loaded<ItineraryDetail> =>
  useGet([...queryKeys.itineraries, 'one', key], `/api/v1/itineraries/${encodeURIComponent(key)}`);

/** Like `api`, for changes: if the session has ended, the whole page learns of it and leads to the login. */
export function useSend(): <T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Promise<T> {
  const { mutateAsync } = useMutation({
    mutationFn: ({ method, path, body }: { method: string; path: string; body?: unknown }) => api<unknown>(method, path, body),
  });
  return <T>(method: string, path: string, body?: unknown) => mutateAsync({ method, path, body }) as Promise<T>;
}

const SAVED = {
  city: { field: 'savedCityKeys', path: '/api/v1/me/saved-cities' },
  itinerary: { field: 'savedItineraryKeys', path: '/api/v1/me/saved-itineraries' },
} as const;
type SavedKind = keyof typeof SAVED;

/** A press on a heart that the server has not answered yet. */
interface Press {
  kind: SavedKind;
  key: string;
  saved: boolean;
}
const PRESSES = { mutationKey: ['saved'], status: 'pending' } as const;

/** What is saved once all presses are stored. The last one on each heart counts. */
function withPresses(stored: string[], presses: Press[]): string[] {
  const keys = new Set(stored);
  for (const { key, saved } of presses) {
    if (saved) keys.add(key);
    else keys.delete(key);
  }
  return [...keys];
}

/**
 * Saving and removing cities or ready-made trips. Changes show at once. One that
 * fails is gone again, with a message. Visitors are sent to log in first.
 */
export function useToggleSaved(kind: SavedKind): {
  keys: string[];
  isSaved(key: string): boolean;
  toggle(key: string): void;
} {
  const { me, error: unknown, retry } = useMe();
  const client = useQueryClient();
  const showStatus = useStatus();
  const t = useTranslations('saved');

  const { mutate } = useMutation({
    mutationKey: PRESSES.mutationKey,
    // One after another, so that the last press on a heart is also the last to be stored.
    scope: { id: 'saved' },
    mutationFn: ({ kind, key, saved }: Press) =>
      api<Me>(saved ? 'PUT' : 'DELETE', `${SAVED[kind].path}/${encodeURIComponent(key)}`),
    onSuccess: async (_, press) => {
      // An answer from before this change would undo it on screen.
      await client.cancelQueries({ queryKey: queryKeys.me });
      const { field } = SAVED[press.kind];
      client.setQueryData<Me | null>(queryKeys.me, (me) => me && { ...me, [field]: withPresses(me[field], [press]) });
    },
    onError: (error) => showStatus(t('failed', { reason: errorText(error) }), 'error'),
    onSettled: () => {
      if (client.isMutating({ mutationKey: PRESSES.mutationKey }) === 1) {
        void client.invalidateQueries({ queryKey: queryKeys.me });
      }
    },
  });

  const keysIn = (me: Me | null | undefined, presses: Press[]) =>
    me ? withPresses(me[SAVED[kind].field], presses.filter((press) => press.kind === kind)) : [];
  const keys = keysIn(
    me,
    useMutationState({ filters: PRESSES, select: ({ state }) => state.variables as Press }),
  );

  const toggle = (key: string) => {
    if (me) {
      // Read afresh: a second press can come before the first one is drawn.
      const presses = client.getMutationCache().findAll(PRESSES).map(({ state }) => state.variables as Press);
      const now = keysIn(client.getQueryData<Me | null>(queryKeys.me), presses);
      mutate({ kind, key, saved: !now.includes(key) });
    } else if (me === null) goTo(accountPage('/login', currentPage()));
    else if (unknown) {
      showStatus(t('failed', { reason: errorText(unknown) }), 'error');
      retry();
    } else showStatus(t('loading'));
  };
  return { keys, isSaved: (key) => keys.includes(key), toggle };
}

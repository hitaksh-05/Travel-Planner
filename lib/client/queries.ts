import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useStatus } from '@/components/ui/Status';
import { accountPage } from '@/lib/domain/pages';
import type { City, CostLevel, ItinerarySummary, Me, TripSummary } from '@/lib/domain/types';
import { api, ApiError } from './api';
import { errorText } from './errorText';
import { currentPage, goTo } from './navigate';
import { queryKeys } from './queryClient';

/** What a screen needs of a request. */
export interface Loaded<T> {
  data: T | undefined;
  /** Set only when there is nothing to show instead. */
  error: Error | null;
  loading: boolean;
  retry(): void;
}

function useGet<T>(queryKey: QueryKey, path: string): Loaded<T> {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) => api<T>('GET', path, undefined, signal),
  });
  const loading = data === undefined && isFetching;
  return { data, error: data === undefined && !loading ? error : null, loading, retry: () => void refetch() };
}

/** The logged-in person: undefined until known, null when logged out. */
export function useMe(): { me: Me | null | undefined; error: Error | null; retry(): void } {
  const { data, error, refetch } = useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      try {
        return await api<Me>('GET', '/api/v1/me', undefined, signal);
      } catch (failure) {
        if (failure instanceof ApiError && failure.code === 'LOGIN_REQUIRED') return null;
        throw failure;
      }
    },
  });
  return { me: data, error: data === undefined ? error : null, retry: () => void refetch() };
}

type Filters = Record<string, string | number | undefined>;

/**
 * A list with a search text. It asks once typing pauses, and shows nothing for
 * the earlier text meanwhile. Empty filters are left out.
 */
function useList<T>(name: readonly string[], path: string, { q, ...filters }: Filters): Loaded<T[]> {
  const typed = String(q ?? '').trim();
  const settled = useSettled(typed);
  const used = Object.entries({ q: settled, ...filters }).flatMap(([key, value]) =>
    value === undefined || value === '' ? [] : [[key, String(value)]],
  );
  const query = new URLSearchParams(used).toString();
  const list = useGet<T[]>([...name, query], query ? `${path}?${query}` : path);
  return typed === settled ? list : { ...list, data: undefined, error: null, loading: true };
}

function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 250);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

/** The person's own trips, soonest first. */
export const useTrips = (q?: string): Loaded<TripSummary[]> => useList(queryKeys.trips, '/api/v1/trips', { q });

export const useCities = (filters: { q?: string; region?: string; costLevel?: CostLevel } = {}): Loaded<City[]> =>
  useList(queryKeys.cities, '/api/v1/cities', filters);

export const useItineraries = (
  filters: { q?: string; region?: string; style?: string; maxDays?: number } = {},
): Loaded<ItinerarySummary[]> => useList(queryKeys.itineraries, '/api/v1/itineraries', filters);

const SAVED = {
  city: { field: 'savedCityKeys', path: '/api/v1/me/saved-cities' },
  itinerary: { field: 'savedItineraryKeys', path: '/api/v1/me/saved-itineraries' },
} as const;

/**
 * Saving and removing cities or ready-made trips. Changes show at once; one that
 * fails is put back, with a message. Visitors are sent to log in first.
 */
export function useToggleSaved(kind: keyof typeof SAVED): { isSaved(key: string): boolean; toggle(key: string): void } {
  const { field, path } = SAVED[kind];
  const { me, error: unknown, retry } = useMe();
  const client = useQueryClient();
  const showStatus = useStatus();
  const t = useTranslations('saved');

  const setSaved = (key: string, saved: boolean) =>
    client.setQueryData<Me | null>(queryKeys.me, (current) => {
      if (!current) return current;
      const others = current[field].filter((other) => other !== key);
      return { ...current, [field]: saved ? [...others, key] : others };
    });

  const { mutate } = useMutation({
    mutationKey: ['saved'],
    // One after another, so that the last press on a heart is also the last to be stored.
    scope: { id: 'saved' },
    mutationFn: ({ key, saved }: { key: string; saved: boolean }) =>
      api<Me>(saved ? 'PUT' : 'DELETE', `${path}/${encodeURIComponent(key)}`),
    onMutate: async ({ key, saved }) => {
      // An answer from before this change would undo it on screen.
      await client.cancelQueries({ queryKey: queryKeys.me });
      setSaved(key, saved);
    },
    onError: (error, { key, saved }) => {
      setSaved(key, !saved);
      showStatus(t('failed', { reason: errorText(error) }), 'error');
    },
    // The answers are not used, because an early one lacks later changes.
    onSettled: () => {
      if (client.isMutating({ mutationKey: ['saved'] }) === 1) void client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });

  const isSaved = (key: string) => me?.[field].includes(key) ?? false;
  const toggle = (key: string) => {
    if (me) mutate({ key, saved: !isSaved(key) });
    else if (me === null) goTo(accountPage('/login', currentPage()));
    else if (unknown) {
      showStatus(t('failed', { reason: errorText(unknown) }), 'error');
      retry();
    } else showStatus(t('loading'));
  };
  return { isSaved, toggle };
}

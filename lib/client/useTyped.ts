import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import type { Me } from '@/lib/domain/types';
import type { Opened } from './editQueue';
import { dropDraft, keepDraft, readDraft } from './draft';
import { queryKeys } from './queryClient';

interface Draft<T> {
  start: T;
  values: T;
  opened?: Opened;
}

/**
 * What is typed in a form that starts with `start`. If the login ends before it
 * is saved, for whatever reason, it is there again when the same person is back
 * in this tab. Use `hasTyped` with the same name to open the form for them.
 * Forms about a trip use it through `useTripForm`, which adds `trip`.
 */
export function useTyped<T extends object>(
  userId: string,
  name: string,
  start: T,
  trip?: { opened: Opened; upToDate(opened: Opened): Opened },
): {
  values: T;
  change(changes: Partial<T>): void;
  /** What the form started with, so that only what differs from it is sent. */
  start: T;
  /** Changes both the start and the values, for when the start is not true any more. */
  restart(changes: Partial<T>): void;
  /** The trip that the form started from. */
  opened?: Opened;
  /** The values are from before the login ended. */
  restored: boolean;
} {
  const client = useQueryClient();
  const [draft] = useState(() => readDraft<Draft<T>>(userId, name));
  const [state, setState] = useState<Draft<T>>(draft ?? { start, values: start, opened: trip?.opened });

  const keep = useEffectEvent(() => {
    const typed = state.values !== state.start;
    if (typed && client.getQueryData<Me | null>(queryKeys.me) === null) {
      keepDraft(userId, name, { ...state, opened: state.opened && trip?.upToDate(state.opened) });
    }
  });
  useEffect(() => {
    dropDraft(userId, name);
    return () => keep();
  }, [userId, name]);

  return {
    ...state,
    change: (changes) => setState((current) => ({ ...current, values: { ...current.values, ...changes } })),
    restart: (changes) =>
      setState((current) => ({ ...current, start: { ...current.start, ...changes }, values: { ...current.values, ...changes } })),
    restored: draft !== null,
  };
}

export const hasTyped = (userId: string, name: string): boolean => readDraft(userId, name) !== null;

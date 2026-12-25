import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Me } from '@/lib/domain/types';
import type { Opened } from './editQueue';
import { dropDraft, keepDraft, readDraft } from './draft';
import { queryKeys } from './queryClient';

interface Draft<T> {
  start: T;
  values: T;
  opened?: Opened;
  /** Kept because the form was gone, not because the login ended. */
  removed?: true;
}

/**
 * What is typed in a form that starts with `start`. If the login ends before it
 * is saved, for whatever reason, it is there again when the same person is back
 * in this tab. Use `hasTyped` with the same name to open the form for them.
 * With `always`, that also goes for a form that the page took away, until `forget`.
 * Forms about a trip use it through `useTripForm`, which adds `trip`.
 */
export function useTyped<T extends object>(
  userId: string,
  name: string,
  start: T,
  trip?: { opened: Opened; upToDate(opened: Opened): Opened },
  always = false,
): {
  values: T;
  change(changes: Partial<T>): void;
  /** What the form started with, so that only what differs from it is sent. */
  start: T;
  /** Changes both the start and the values, for when the start is not true any more. */
  restart(changes: Partial<T>): void;
  /** For when the form is closed on purpose or its contents are saved. */
  forget(): void;
  /** The trip that the form started from. */
  opened?: Opened;
  /** The values are from before the login ended. */
  restored: boolean;
} {
  const client = useQueryClient();
  const [draft] = useState(() => readDraft<Draft<T>>(userId, name));
  const [state, setState] = useState<Draft<T>>(() => {
    if (!draft) return { start, values: start, opened: trip?.opened };
    return draft.removed ? { ...draft, start: withoutLost(draft.start, start) } : draft;
  });
  const isForgotten = useRef(false);

  const keep = useEffectEvent(() => {
    const typed = state.values !== state.start;
    const me = client.getQueryData<Me | null>(queryKeys.me);
    // Undefined after a logout, when nothing may be kept.
    if (!typed || isForgotten.current || !(me === null || (me && always))) return;
    const { start, values, opened } = state;
    keepDraft(userId, name, { start, values, opened: opened && trip?.upToDate(opened), ...(me && { removed: true }) });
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
    forget: () => {
      isForgotten.current = true;
      dropDraft(userId, name);
    },
    restored: draft !== null && !draft.removed,
  };
}

/** What is empty by now was removed with the form, so what the form has of it counts as typed. */
function withoutLost<T extends object>(before: T, now: T): T {
  return { ...before, ...Object.fromEntries(Object.entries(now).filter(([, value]) => value === '')) };
}

export const hasTyped = (userId: string, name: string): boolean => readDraft(userId, name) !== null;

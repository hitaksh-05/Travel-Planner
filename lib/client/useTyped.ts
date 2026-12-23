import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import type { Me } from '@/lib/domain/types';
import { dropDraft, keepDraft, readDraft } from './draft';
import { queryKeys } from './queryClient';

interface Draft<T> {
  start: T;
  values: T;
}

/**
 * What is typed in a form that starts with `start`. If the login ends before it
 * is saved, for whatever reason, it is there again when the same person is back
 * in this tab. Use `hasTyped` with the same name to open the form for them.
 */
export function useTyped<T extends object>(userId: string, name: string, start: T): {
  values: T;
  change(changes: Partial<T>): void;
  /** What the form started with, so that only what differs from it is sent. */
  start: T;
  /** The values are from before the login ended. */
  restored: boolean;
} {
  const client = useQueryClient();
  const [draft] = useState(() => readDraft<Draft<T>>(userId, name));
  const [state, setState] = useState<Draft<T>>(draft ?? { start, values: start });

  const keep = useEffectEvent(() => {
    const typed = state.values !== state.start;
    if (typed && client.getQueryData<Me | null>(queryKeys.me) === null) keepDraft(userId, name, state);
  });
  useEffect(() => {
    dropDraft(userId, name);
    return () => keep();
  }, [userId, name]);

  return {
    ...state,
    change: (changes) => setState((current) => ({ ...current, values: { ...current.values, ...changes } })),
    restored: draft !== null,
  };
}

export const hasTyped = (userId: string, name: string): boolean => readDraft(userId, name) !== null;

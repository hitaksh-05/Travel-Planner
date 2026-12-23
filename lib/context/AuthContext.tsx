import { useMemo } from 'react';
import type { CurrencyCode, User } from '@/types';
import { useMe } from '@/lib/client/queries';

/** Only for screens that still await their rebuild. Everything new uses `useMe`. */
export function useAuth() {
  const { me } = useMe();
  const user = useMemo<User | null>(
    () =>
      me
        ? {
            id: me.id,
            name: me.name,
            email: me.email,
            avatar: me.photoUrl ?? '',
            currency: me.currency as CurrencyCode,
            language: 'en',
            role: me.role,
            savedItineraries: me.savedItineraryKeys,
          }
        : null,
    [me],
  );
  return {
    user,
    loading: me === undefined,
    isAuthenticated: user !== null,
    /** The old route is gone, so for now this does nothing. */
    updateUser: async (changes: Partial<User>) => void changes,
  };
}

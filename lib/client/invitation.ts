// The secret of an invitation or friend link that someone opened before logging in. It waits in
// this browser, also through signing up and the email that confirms the address,
// which opens another tab. Logging out empties the storage.

const KEPT_FOR = 24 * 60 * 60 * 1000;

/** One kind of secret link, under its own name in the storage. */
function kept(key: string) {
  return {
    keep(token: string): void {
      try {
        localStorage.setItem(key, JSON.stringify({ token, until: Date.now() + KEPT_FOR }));
      } catch {
        // Blocked by the browser's settings. Then the link has to be opened again.
      }
    },
    read(): string | null {
      try {
        const { token, until } = JSON.parse(localStorage.getItem(key) ?? '{}') as { token?: string; until?: number };
        if (typeof token === 'string' && until !== undefined && until > Date.now()) return token;
        localStorage.removeItem(key);
      } catch {
        // As above.
      }
      return null;
    },
    drop(): void {
      try {
        localStorage.removeItem(key);
      } catch {
        // As above.
      }
    },
  };
}

export const { keep: keepInvitation, read: readInvitation, drop: dropInvitation } = kept('invitation');
export const friendLink = kept('friend');

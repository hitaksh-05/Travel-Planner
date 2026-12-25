// The secret of an invitation that someone opened before logging in. It waits in
// this browser, also through signing up and the email that confirms the address,
// which opens another tab. Logging out empties the storage.

const KEY = 'invitation';
const KEPT_FOR = 24 * 60 * 60 * 1000;

export function keepInvitation(token: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ token, until: Date.now() + KEPT_FOR }));
  } catch {
    // Blocked by the browser's settings. Then the link has to be opened again.
  }
}

export function readInvitation(): string | null {
  try {
    const { token, until } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { token?: string; until?: number };
    if (typeof token === 'string' && until !== undefined && until > Date.now()) return token;
    localStorage.removeItem(KEY);
  } catch {
    // As above.
  }
  return null;
}

export function dropInvitation(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // As above.
  }
}

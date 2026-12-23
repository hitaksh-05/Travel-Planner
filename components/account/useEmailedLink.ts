import { useEffect, useState } from 'react';
import { safeReturnTo } from '@/lib/domain/returnTo';

export interface EmailedLink {
  /** Null when the address has none, for example after loading the page again. */
  token: string | null;
  returnTo: string | null;
}

/**
 * Reads the secret from the address of an emailed link and takes it out of the
 * address bar and the history. Undefined at first. Nothing is sent to the server
 * here, because mail scanners open links too.
 */
export function useEmailedLink(): EmailedLink | undefined {
  const [link, setLink] = useState<EmailedLink>();
  useEffect(() => {
    // Next.js writes the address once more when it starts, right after effects.
    const timer = setTimeout(() => {
      const query = new URLSearchParams(window.location.search);
      const token = query.get('token');
      setLink({ token, returnTo: safeReturnTo(query.get('returnTo')) });
      query.delete('token');
      const rest = query.toString();
      if (token) window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
    });
    return () => clearTimeout(timer);
  }, []);
  return link;
}

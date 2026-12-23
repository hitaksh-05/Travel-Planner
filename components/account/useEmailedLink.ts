import { useEffect, useState } from 'react';
import { currentPage, reload } from '@/lib/client/navigate';
import { safeReturnTo } from '@/lib/domain/returnTo';

export interface EmailedLink {
  /** Null when the address has none, for example after loading the page again. */
  token: string | null;
  returnTo: string | null;
}

const hashToken = () => new URLSearchParams(window.location.hash.slice(1)).get('token');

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
      const token = hashToken();
      setLink({ token, returnTo: safeReturnTo(new URLSearchParams(window.location.search).get('returnTo')) });
      if (token) window.history.replaceState(null, '', currentPage());
    });
    // Another link opened in this tab: only the part after `#` differs, so the browser does not load the page.
    const onHashChange = () => {
      if (hashToken()) reload();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);
  return link;
}

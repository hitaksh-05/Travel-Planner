'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useStatus } from '@/components/ui/Status';
import { api } from '@/lib/client/api';
import { endQueues } from '@/lib/client/editQueues';
import { errorText } from '@/lib/client/errorText';
import { currentPage, goTo, reload } from '@/lib/client/navigate';
import { useMe } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { forgetPerson, hearOtherTabs, tellOtherTabs } from '@/lib/client/session';
import { accountPage, isEmailedPage, isProtectedPage } from '@/lib/domain/pages';

interface LogOut {
  logOut(): void;
  busy: boolean;
  /** For when the server has ended the session already, as after deleting an account. */
  end(nextPage: string): void;
}
const LogOutContext = createContext<LogOut>({ logOut: () => {}, busy: false, end: () => {} });

/** Ends the session, forgets the person in every open tab, and shows the login page. */
export const useLogOut = (): LogOut => useContext(LogOutContext);

/**
 * Keeps every tab in step with who is logged in. Protected pages lead visitors
 * to the login page and back; the server decides what anyone really gets.
 */
export function Session({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const showStatus = useStatus();
  const pathname = usePathname();
  const { me } = useMe();
  const [busy, setBusy] = useState(false);
  /** The page about to load. Until it does nothing is shown, so that no copy the browser keeps for Back has anything private. */
  const [next, setNext] = useState<string | null>(null);

  const needsLogin = next === null && me === null && isProtectedPage(pathname);
  useEffect(() => {
    if (needsLogin) goTo(accountPage('/login', currentPage()));
  }, [needsLogin]);

  useEffect(() => {
    if (next !== null) goTo(next);
  }, [next]);

  const leave = useCallback(
    (page: string) => {
      setNext(page);
      forgetPerson(client);
    },
    [client],
  );

  const lastId = useRef<string>(undefined);
  useEffect(() => {
    if (!me) return;
    if (lastId.current !== undefined && lastId.current !== me.id) {
      // Someone else logged in from another tab. The page of an emailed link would
      // lose its secret, so there only what the other person had loaded goes.
      if (isEmailedPage(window.location.pathname)) {
        endQueues(client);
        client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== queryKeys.me[0] });
      } else reload();
    }
    lastId.current = me.id;
  }, [me, client]);

  useEffect(
    () =>
      hearOtherTabs((news) => {
        if (news === 'logged-out' && isEmailedPage(window.location.pathname)) forgetPerson(client);
        else if (news === 'logged-out') leave(isProtectedPage(window.location.pathname) ? '/login' : currentPage());
        else void client.invalidateQueries({ queryKey: queryKeys.me });
      }),
    [client, leave],
  );

  useEffect(() => {
    // Back can show the copy that the browser kept of a page, from before a logout or
    // another login. It is kept hidden, so that nothing old is seen before it is loaded again.
    const isKept = ({ persisted }: PageTransitionEvent) => persisted && !isEmailedPage(window.location.pathname);
    const onHide = (event: PageTransitionEvent) => {
      if (isKept(event)) document.body.hidden = true;
    };
    const onShow = (event: PageTransitionEvent) => {
      if (isKept(event)) reload();
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  const end = (nextPage: string) => {
    tellOtherTabs('logged-out');
    leave(nextPage);
  };

  const logOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api('POST', '/api/auth/sign-out');
      end('/login');
    } catch (error) {
      // Still logged in, so do not pretend otherwise.
      showStatus(errorText(error), 'error');
      setBusy(false);
    }
  };

  return (
    <LogOutContext value={{ logOut: () => void logOut(), busy, end }}>
      {needsLogin || next !== null ? null : children}
    </LogOutContext>
  );
}

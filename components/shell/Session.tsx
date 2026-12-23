'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useStatus } from '@/components/ui/Status';
import { api } from '@/lib/client/api';
import { errorText } from '@/lib/client/errorText';
import { currentPage, goTo, reload } from '@/lib/client/navigate';
import { useMe } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { forgetPerson, hearOtherTabs, tellOtherTabs } from '@/lib/client/session';
import { accountPage, isProtectedPage } from '@/lib/domain/pages';

interface LogOut {
  logOut(): void;
  busy: boolean;
}
const LogOutContext = createContext<LogOut>({ logOut: () => {}, busy: false });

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
    // Someone else logged in from another tab.
    if (me && lastId.current !== undefined && lastId.current !== me.id) reload();
    if (me) lastId.current = me.id;
  }, [me]);

  useEffect(
    () =>
      hearOtherTabs((news) => {
        if (news === 'logged-out') leave(isProtectedPage(window.location.pathname) ? '/login' : currentPage());
        else void client.invalidateQueries({ queryKey: queryKeys.me });
      }),
    [client, leave],
  );

  useEffect(() => {
    // Back can show a stored copy of a page, from before a logout elsewhere.
    const onShow = ({ persisted }: PageTransitionEvent) => {
      if (persisted && isProtectedPage(window.location.pathname)) reload();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  const logOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api('POST', '/api/auth/sign-out');
      tellOtherTabs('logged-out');
      leave('/login');
    } catch (error) {
      // Still logged in, so do not pretend otherwise.
      showStatus(errorText(error), 'error');
      setBusy(false);
    }
  };

  return (
    <LogOutContext value={{ logOut: () => void logOut(), busy }}>
      {needsLogin || next !== null ? null : children}
    </LogOutContext>
  );
}

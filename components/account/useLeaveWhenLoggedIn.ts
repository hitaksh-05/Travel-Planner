import { useEffect, useRef } from 'react';
import { goTo } from '@/lib/client/navigate';
import { useMe } from '@/lib/client/queries';

/** Someone who is logged in already, perhaps in another tab, does not need this page. */
export function useLeaveWhenLoggedIn(next: string, enabled = true): void {
  const { me } = useMe();
  const left = useRef(false);
  useEffect(() => {
    if (!me || !enabled || left.current) return;
    left.current = true;
    goTo(next);
  }, [me, next, enabled]);
}

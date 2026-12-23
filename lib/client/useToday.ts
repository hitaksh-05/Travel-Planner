import { useSyncExternalStore } from 'react';
import { todayLocal, type DateStr } from '@/lib/domain/dates';

/**
 * The date on the visitor's own calendar, also when the page stays open past
 * midnight. Null on the server and while the page starts up, because pages are
 * built long before they are seen.
 */
export function useToday(): DateStr | null {
  return useSyncExternalStore(listen, () => todayLocal(), () => null);
}

function listen(check: () => void): () => void {
  const timer = setInterval(check, 60_000);
  // Timers rest while a tab is hidden or the computer sleeps.
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
}

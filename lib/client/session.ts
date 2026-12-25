import type { QueryClient } from '@tanstack/react-query';
import { endQueues } from './editQueues';
import { forgetSaved } from './offline';

/** `changed`: logged in, or details such as the confirmed address are different. */
export type SessionNews = 'changed' | 'logged-out';

let channel: BroadcastChannel | undefined;
const getChannel = () => (channel ??= new BroadcastChannel('session'));

export function tellOtherTabs(news: SessionNews): void {
  getChannel().postMessage(news);
}

/** Returns a function that stops listening. */
export function hearOtherTabs(listen: (news: SessionNews) => void): () => void {
  const onMessage = ({ data }: MessageEvent<SessionNews>) => listen(data);
  getChannel().addEventListener('message', onMessage);
  return () => getChannel().removeEventListener('message', onMessage);
}

/**
 * Removes what this browser keeps about a person. Nothing else uses the storage,
 * so all of it goes, and with it what the previous version of the site left.
 */
export function forgetPerson(client: QueryClient): void {
  // First, so that no edit is kept again after the storage is empty.
  endQueues(client);
  client.clear();
  // Also stops later saves of this page.
  forgetSaved();
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      window[storage].clear();
    } catch {
      // Blocked by the browser's settings, so nothing was ever stored.
    }
  }
}

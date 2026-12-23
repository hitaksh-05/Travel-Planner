import { after } from 'next/server';

/**
 * Runs `work` once the reply has been sent. Next.js keeps the server alive for
 * it (on Vercel through `waitUntil`), but does not retry it, so `work` must
 * handle its own failures.
 */
export function afterReply(work: () => Promise<void>): void {
  after(work);
}

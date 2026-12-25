import type { Instrumentation } from 'next';

/** Runs once when a server starts, so that one with missing settings refuses to start. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env } = await import('./lib/server/env');
  env();
}

/** For errors in pages. Routes under `/api/v1` deal with their own. */
export const onRequestError: Instrumentation.onRequestError = async (error, { method }, { routePath }) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { describeError, logger } = await import('./lib/server/logger');
  const { digest } = error as { digest?: string };
  // The route, not the address, which can hold the key of a shared trip.
  logger.error('page_failed', { ref: digest, method, path: routePath, error: describeError(error) });
};

/** Errors in a loop should not send reports without end. */
let left = 5;

/**
 * Sends an error to Sentry, if a DSN was set when building. Sentry's code is only
 * loaded for the first error, so it costs other visitors nothing.
 */
export function reportFault(error: unknown): void {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  // The server has reported those with a digest itself.
  if (!(error instanceof Error) || 'digest' in error || left === 0) return;
  left -= 1;
  import('./sentry').then(({ send }) => send(error)).catch(() => {
    // Offline or blocked. Nothing is lost but the report.
  });
}

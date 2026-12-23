import { reportFault } from '@/lib/client/monitoring';

// Errors that no page has dealt with.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  window.addEventListener('error', ({ error }) => reportFault(error));
  window.addEventListener('unhandledrejection', ({ reason }) => reportFault(reason));
}

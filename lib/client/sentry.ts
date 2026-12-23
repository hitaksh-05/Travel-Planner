import { captureException, init } from '@sentry/browser';
import { cleanReport } from '@/lib/domain/faultReport';

init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // `reportFault` decides what is sent. Nothing else is watched.
  defaultIntegrations: false,
  sendClientReports: false,
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  beforeSend: (event) => cleanReport(event),
});

export function send(error: Error): void {
  captureException(error);
}

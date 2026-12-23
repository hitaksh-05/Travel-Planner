import type { ErrorEvent, NodeClient } from '@sentry/node';
import { cleanReport } from '@/lib/domain/faultReport';
import { afterReply } from './background';

/** What `describeError` gives. */
interface Description {
  name?: string;
  message?: string;
  query?: string;
  code?: string;
  table?: string;
  constraint?: string;
  stack?: string[];
  cause?: Description;
}

/**
 * Sends a logged error to Sentry, if a DSN is set. It gets what the log gets,
 * which already leaves out database contents, and `cleanReport` checks it again.
 * Never throws.
 */
export function reportFault(event: string, fields: Record<string, unknown>): void {
  if (!process.env.SENTRY_DSN) return;
  const work = () => send(event, fields).catch(() => console.warn('An error could not be sent to Sentry.'));
  try {
    // Keeps the server alive until it is sent.
    afterReply(work);
  } catch {
    // Not during a request.
    void work();
  }
}

let shared: Promise<{ sentry: typeof import('@sentry/node'); client: NodeClient }> | undefined;

/** Loaded with the first error, because most servers never need it. */
async function start() {
  const sentry = await import('@sentry/node');
  const client = sentry.initWithoutDefaultIntegrations({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? 'other',
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    sendClientReports: false,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    beforeSend: (report) => cleanReport(report),
  });
  if (!client) throw new Error('Sentry did not start.');
  return { sentry, client };
}

async function send(fault: string, { ref, method, path, error, errors }: Record<string, unknown>): Promise<void> {
  const { sentry, client } = await (shared ??= start());
  const first = (error ?? (errors as unknown[] | undefined)?.[0]) as Description | undefined;
  const values: NonNullable<ErrorEvent['exception']>['values'] = [];
  for (let each = first; each; each = each.cause) {
    const { name = 'Error', message, query, code, table, constraint, stack } = each;
    values.push({
      type: name,
      value: message ?? query ?? [code, table, constraint].filter(Boolean).join(' '),
      stacktrace: stack && { frames: sentry.defaultStackParser(stack.join('\n')) },
    });
  }
  client.captureEvent({
    level: 'error',
    // Sentry wants the original cause first.
    ...(values.length > 0 ? { exception: { values: values.reverse() } } : { message: fault }),
    tags: { fault, ref, method, path } as Record<string, string>,
  });
  await client.flush(5_000);
}

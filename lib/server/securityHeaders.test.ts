import { expect, it } from 'vitest';
import { contentSecurityPolicy } from './securityHeaders';

it('the policy names a host for error reports only when there is one, and allows eval only while developing', () => {
  const plain = contentSecurityPolicy({ development: false });
  expect(plain).toContain("connect-src 'self';");
  expect(plain).not.toContain('unsafe-eval');
  const sentryDsn = 'https://public@o1.ingest.de.sentry.io/2';
  expect(contentSecurityPolicy({ development: true, sentryDsn })).toContain(
    "connect-src 'self' https://o1.ingest.de.sentry.io;",
  );
  expect(contentSecurityPolicy({ development: true })).toContain("'unsafe-eval'");
});

import { describe, expect, it } from 'vitest';
import { cleanReport, hideSecrets } from './faultReport';

const TOKEN = 'aB3dE5fG7hJ9kL2mN4pQ6rS8';

describe('hideSecrets', () => {
  it.each([
    [`failed at https://site.test/reset-password#token=${TOKEN}`, 'failed at https://site.test/reset-password'],
    [`/confirm-email?returnTo=/trips#token=${TOKEN} is wrong`, '/confirm-email is wrong'],
    [`Bearer ${TOKEN}`, 'Bearer [secret]'],
    ['no user ana.lima+trip@mail.example.test here', 'no user [email] here'],
    ['email=ana%40example.test', 'email=[email]'],
    ['/api/v1/shared/k3y/copy', '/api/v1/shared/[key]/copy'],
  ])('hides what is private in %s', (text, safe) => expect(hideSecrets(text)).toBe(safe));

  it.each([
    "Cannot read properties of undefined (reading 'stops')",
    'users_email_lowercase_unique_constraint',
    '6f1c1e5e-8a56-4c39-9d0c-3f1f4c1b2a77',
  ])('keeps %s', (text) => expect(hideSecrets(text)).toBe(text));
});

it('a report keeps only what is needed to find the fault', () => {
  const report = cleanReport({
    event_id: 'e1',
    level: 'error',
    message: 'for ana@example.test',
    request: { url: 'https://site.test/', cookies: { session: 'private' }, data: 'private', headers: { cookie: 'private' } },
    user: { email: 'private', ip_address: 'private' },
    breadcrumbs: [{ message: 'private' }],
    extra: { body: 'private' },
    contexts: { state: { value: 'private' } },
    server_name: 'private',
    tags: { path: '/shared/private-key', other: 'private' },
    exception: {
      values: [
        {
          type: 'Error',
          value: `ana@example.test ${TOKEN}`,
          stacktrace: {
            frames: [{ filename: `https://site.test/reset-password#token=${TOKEN}`, lineno: 3, vars: { a: 'private' }, context_line: 'private' }],
          },
        },
      ],
    },
  });
  expect(JSON.stringify(report)).not.toMatch(/private|ana@|aB3dE5/);
  expect(report).toMatchObject({
    message: 'for [email]',
    tags: { path: '/shared/[key]' },
    exception: { values: [{ type: 'Error', value: '[email] [secret]', stacktrace: { frames: [{ filename: 'https://site.test/reset-password', lineno: 3 }] } }] },
  });
});

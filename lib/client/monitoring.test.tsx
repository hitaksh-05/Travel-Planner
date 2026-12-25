import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const TOKEN = 'aB3dE5fG7hJ9kL2mN4pQ6rS8';
const sent: string[] = [];

beforeEach(() => {
  sent.length = 0;
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@reports.example.test/1');
  vi.stubGlobal('fetch', async (_: string, { body }: RequestInit) => {
    sent.push(typeof body === 'string' ? body : new TextDecoder().decode(body as Uint8Array));
    return new Response('{}');
  });
  document.cookie = 'hint=private-cookie';
  window.history.replaceState(null, '', `/reset-password#token=${TOKEN}`);
});
afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
  document.cookie = 'hint=; max-age=0';
});

it('an error in the browser is reported without the token in the address, cookies or email addresses', async () => {
  const { reportFault } = await import('./monitoring');
  reportFault(new TypeError(`No ana@example.test at ${window.location.href}`));
  await vi.waitFor(() => expect(sent).toHaveLength(1), 5_000);
  expect(sent[0]).toContain('"type":"TypeError"');
  expect(sent[0]).not.toMatch(/aB3dE5|private-cookie|ana@/);
  // Asks Sentry not to add the visitor's network address either.
  expect(sent[0]).toContain('"infer_ip":"never"');
});

it('errors of the server and endless ones are not repeated', async () => {
  const { reportFault } = await import('./monitoring');
  reportFault(Object.assign(new Error('from the server'), { digest: '1' }));
  reportFault('not an error');
  for (let i = 0; i < 9; i++) reportFault(new Error(`again ${i}`));
  await vi.waitFor(() => expect(sent).toHaveLength(5), 5_000);
  expect(sent.join()).not.toContain('from the server');
});

it('nothing is sent without a DSN', async () => {
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
  const { reportFault } = await import('./monitoring');
  reportFault(new Error('x'));
  await new Promise((done) => setTimeout(done, 100));
  expect(sent).toHaveLength(0);
});

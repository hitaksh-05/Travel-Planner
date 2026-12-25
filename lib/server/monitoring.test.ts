import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gunzipSync } from 'node:zlib';
import { DrizzleQueryError } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import * as background from './background';
import { describeError, logger } from './logger';

const TOKEN = 'aB3dE5fG7hJ9kL2mN4pQ6rS8';
const received: string[] = [];
let later: Promise<void>[] = [];
let server: Server;

beforeAll(async () => {
  // Stands in for Sentry, so that what really leaves the server is checked.
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const body = Buffer.concat(chunks);
      received.push((request.headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body).toString());
      response.end('{}');
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  vi.stubEnv('SENTRY_DSN', `http://public@127.0.0.1:${(server.address() as AddressInfo).port}/1`);
});
beforeEach(() => {
  received.length = 0;
  later = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(background, 'afterReply').mockImplementation((work) => void later.push(work()));
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  server.close();
});

it('a logged error reaches Sentry without tokens, cookies, bodies or email addresses', async () => {
  const error = new Error(`No mail to ana@example.test: https://site.test/reset-password#token=${TOKEN}`, {
    cause: new DrizzleQueryError('select * from app.users where email = $1', ['ana@example.test'], new Error('gone')),
  });
  logger.error('request_failed', {
    ref: 'ref-1',
    method: 'POST',
    path: '/api/v1/shared/a-share-key/copy',
    cookie: 'private-cookie',
    body: { note: 'private-note' },
    error: describeError(error),
  });
  await Promise.all(later);
  expect(received).toHaveLength(1);
  expect(received[0]).toContain('select * from app.users where email = $1');
  expect(received[0]).toContain('"fault":"request_failed"');
  expect(received[0]).toContain('"ref":"ref-1"');
  expect(received[0]).toContain('/api/v1/shared/[key]/copy');
  expect(received[0]).toContain('monitoring.test.ts');
  expect(received[0]).not.toMatch(/ana@|example\.test|aB3dE5|private|a-share-key/);
});

it('nothing is sent, or left for later, without a DSN', () => {
  const dsn = process.env.SENTRY_DSN;
  vi.stubEnv('SENTRY_DSN', '');
  logger.error('request_failed', { error: describeError(new Error('x')) });
  vi.stubEnv('SENTRY_DSN', dsn);
  expect(later).toHaveLength(0);
  expect(received).toHaveLength(0);
});

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { Db } from './db/client';
import { users } from './db/schema';
import { loadEnv } from './env';
import { AppError } from './errors';
import { allowedOrigins, route } from './http';
import { callRoute, testDb } from './testing';

let db: Db;
let userId: string;
let adminId: string;
beforeAll(async () => {
  ({ db } = await testDb());
  const rows = await db
    .insert(users)
    .values([
      { name: 'Traveller', email: 'traveller@example.test' },
      { name: 'Admin', email: 'admin@example.test', role: 'admin' },
    ])
    .returning({ id: users.id });
  [userId, adminId] = rows.map((row) => row.id);
});
afterEach(() => vi.restoreAllMocks());

const echo = route({ body: z.strictObject({ name: z.string().max(5) }) }, async ({ body }) => body);

function post(body: string | ReadableStream, headers: Record<string, string> = {}): Promise<Response> {
  const request = new Request('http://localhost:3000/api/v1/test', {
    method: 'POST',
    body,
    headers: { origin: 'http://localhost:3000', ...headers },
    ...(typeof body === 'string' ? {} : { duplex: 'half' }),
  } as RequestInit);
  return echo(request, { params: Promise.resolve({}) });
}

describe('errors', () => {
  it('hides what went wrong but gives a reference that is in the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = route({}, async () => {
      throw new Error('password hunter2 failed');
    });
    const { status, json } = await callRoute(broken, {});
    expect(status).toBe(500);
    expect(json).toEqual({ error: { code: 'INTERNAL', ref: expect.stringMatching(/^[0-9a-f-]{8,}$/) } });
    expect(log.mock.calls.flat().join()).toContain(json.error.ref);
  });

  it('keeps the key of a shared trip out of the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = route({}, async () => {
      throw new Error('gone');
    });
    await broken(new Request('http://localhost:3000/api/v1/shared/a-share-key/copy'), { params: Promise.resolve({ key: 'a-share-key' }) });
    const logged = log.mock.calls.flat().join();
    expect(logged).toContain('"path":"/api/v1/shared/[key]/copy"');
    expect(logged).not.toContain('a-share-key');
  });

  it('keeps database values out of the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const duplicate = route({}, async () => {
      await db.insert(users).values({ name: 'Planted Name', email: 'traveller@example.test' });
    });
    expect((await callRoute(duplicate, {})).status).toBe(500);
    const logged = log.mock.calls.flat().join();
    expect(logged).toContain('users_email_unique');
    expect(logged).not.toContain('traveller@example.test');
    expect(logged).not.toContain('Planted Name');
  });

  it('sends the code, details and status of an expected error', async () => {
    const stale = route({}, async () => {
      throw new AppError('STALE_VERSION', { version: 3 });
    });
    const { status, json } = await callRoute(stale, {});
    expect(status).toBe(409);
    expect(json.error).toMatchObject({ code: 'STALE_VERSION', details: { version: 3 } });
  });
});

describe('input', () => {
  it('passes valid input on', async () => {
    expect(await callRoute(echo, { body: { name: 'Ana' } })).toMatchObject({ status: 200, json: { name: 'Ana' } });
  });

  it.each(['{"name":', '', 'null', '[]', '"text"'])('refuses the body %j', async (body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('BAD_INPUT');
  });

  it('refuses unknown fields and says which fields are wrong, without sentences', async () => {
    const { status, json } = await callRoute(echo, { body: { name: 'too long', admin: true } });
    expect(status).toBe(400);
    expect(json.error.details).toEqual({
      issues: expect.arrayContaining([
        { path: 'name', code: 'too_big' },
        { path: 'admin', code: 'unrecognized_keys' },
      ]),
    });
  });

  it('refuses unknown and repeated query fields', async () => {
    const search = route({ query: z.strictObject({ q: z.string().optional() }) }, async ({ query }) => query);
    expect((await callRoute(search, { query: { q: 'x', other: '1' } })).status).toBe(400);
    const repeated = await search(new Request('http://localhost:3000/?q=a&q=b'), { params: Promise.resolve({}) });
    expect(repeated.status).toBe(400);
  });

  it('refuses text the database cannot store', async () => {
    expect((await callRoute(echo, { body: { name: 'a\0b' } })).status).toBe(400);
    const read = route({}, async ({ params }) => params);
    expect((await callRoute(read, { params: { key: 'a\0' } })).status).toBe(404);
  });

  it('refuses schemas that would ignore unknown fields', () => {
    expect(() => route({ body: z.object({ name: z.string() }) }, async () => null)).toThrow(/strictObject/);
  });

  it.each<[string, z.ZodType]>([
    ['an array', z.strictObject({ items: z.array(z.object({ name: z.string() })) })],
    ['an optional field', z.strictObject({ a: z.strictObject({ b: z.object({}).nullable().optional() }) })],
    ['a union', z.union([z.strictObject({ a: z.string() }), z.object({ b: z.string() })])],
    ['a recursive schema', z.strictObject({ a: z.lazy(() => z.looseObject({})) })],
    ['a transformed schema', z.strictObject({ a: z.object({}).transform(() => 1) })],
  ])('refuses them inside %s', (_, body) => {
    expect(() => route({ body }, async () => null)).toThrow(/strictObject/);
  });

  it('accepts nested strict schemas', () => {
    const item = z.strictObject({ name: z.string(), tags: z.record(z.string(), z.string()).optional() });
    expect(() => route({ body: z.strictObject({ items: z.array(item), first: item }) }, async () => null)).not.toThrow();
  });

  it.each([30, 5_000, 40_000])('refuses input nested %i levels deep', async (depth) => {
    const body = route({ body: z.strictObject({ value: z.unknown() }) }, async () => null);
    const request = new Request('http://localhost:3000/', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000' },
      body: `{"value":${'['.repeat(depth)}${']'.repeat(depth)}}`,
    });
    const response = await body(request, { params: Promise.resolve({}) });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('BAD_INPUT');
  });

  it('refuses a body over 100 KB, whether or not its length is declared', async () => {
    const large = JSON.stringify({ name: 'x'.repeat(100 * 1024) });
    expect((await post(large)).status).toBe(413);
    expect((await post(large, { 'content-length': String(large.length) })).status).toBe(413);
    const pulled = vi.fn();
    const endless = new ReadableStream({
      pull(controller) {
        pulled();
        controller.enqueue(new Uint8Array(10_000));
      },
    });
    expect((await post(endless)).status).toBe(413);
    expect(pulled.mock.calls.length).toBeLessThan(20);
  });
});

describe('origin', () => {
  it.each([null, 'null', 'https://evil.example', 'http://localhost:3000.evil.example', 'https://localhost:3000'])(
    'refuses a change from origin %s',
    async (origin) => {
      const { status, json } = await callRoute(echo, { body: { name: 'Ana' }, origin });
      expect(status).toBe(403);
      expect(json.error.code).toBe('FORBIDDEN');
    },
  );

  it.each(['PUT', 'PATCH', 'DELETE'])('checks %s requests too', async (method) => {
    const change = route({}, async () => null);
    expect((await callRoute(change, { method, origin: null })).status).toBe(403);
    expect((await callRoute(change, { method })).status).toBe(200);
  });

  it('allows reading without an origin', async () => {
    expect((await callRoute(route({}, async () => null), { origin: null })).status).toBe(200);
  });

  it('accepts the addresses of the current Vercel deployment', () => {
    const env = loadEnv({ ...process.env, VERCEL_URL: 'app-abc.vercel.app', VERCEL_BRANCH_URL: 'app-git-x.vercel.app' });
    expect(allowedOrigins(env)).toEqual([
      'http://localhost:3000',
      'https://app-abc.vercel.app',
      'https://app-git-x.vercel.app',
    ]);
  });
});

describe('login', () => {
  const personal = route({ auth: 'user' }, async ({ user }) => user);
  const admin = route({ auth: 'admin' }, async ({ user }) => user.role);

  it('refuses visitors', async () => {
    for (const handler of [personal, admin]) {
      const { status, json } = await callRoute(handler, {});
      expect(status).toBe(401);
      expect(json.error.code).toBe('LOGIN_REQUIRED');
    }
  });

  it('gives the logged-in user to the handler', async () => {
    const { json } = await callRoute(personal, { user: userId });
    expect(json).toMatchObject({ id: userId, name: 'Traveller', role: 'user', currency: 'INR' });
  });

  it('keeps ordinary users out of admin routes', async () => {
    const { status, json } = await callRoute(admin, { user: userId });
    expect(status).toBe(403);
    expect(json.error.code).toBe('FORBIDDEN');
    expect((await callRoute(admin, { user: adminId })).json).toBe('admin');
  });

  it('keeps simultaneous test users apart', async () => {
    const [a, b] = await Promise.all([callRoute(personal, { user: userId }), callRoute(personal, { user: adminId })]);
    expect([a.json.id, b.json.id]).toEqual([userId, adminId]);
  });
});

describe('limits', () => {
  const limited = route({ limit: { name: 'test', max: 2, windowSec: 60 } }, async () => null);
  const from = (address: string) =>
    limited(new Request('http://localhost:3000/', { headers: { 'x-forwarded-for': address } }), {
      params: Promise.resolve({}),
    });

  it('limits each address separately and sends Retry-After', async () => {
    expect((await from('192.0.2.1')).status).toBe(200);
    expect((await from('192.0.2.1')).status).toBe(200);
    const refused = await from('192.0.2.1');
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await refused.json()).error.code).toBe('RATE_LIMITED');
    expect((await from('192.0.2.2')).status).toBe(200);
  });

  it('counts an IPv6 network of one customer as one address, and IPv4 written as IPv6 as IPv4', async () => {
    const statuses = [];
    for (const address of ['2001:db8:1:2::1', '2001:DB8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2:3::', '2001:db8:1:3::1']) {
      statuses.push((await from(address)).status);
    }
    for (const address of ['198.51.100.7', '::ffff:198.51.100.7', '::ffff:c633:6407', '::ffff:198.51.100.8']) {
      statuses.push((await from(address)).status);
    }
    expect(statuses).toEqual([200, 200, 429, 200, 200, 200, 429, 200]);
  });

  it('answers 429 even when the wait is unknown', async () => {
    const refuse = route({}, async () => {
      throw new AppError('RATE_LIMITED');
    });
    const { status, json } = await callRoute(refuse, {});
    expect(status).toBe(429);
    expect(json.error.code).toBe('RATE_LIMITED');
  });
});

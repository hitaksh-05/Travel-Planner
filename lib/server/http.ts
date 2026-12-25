import { randomUUID } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { z, type ZodType } from 'zod';
import { hideShareKeys } from '@/lib/domain/faultReport';
import type { ErrorCode } from '@/lib/domain/types';
import { getSessionUser, type SessionUser } from './auth/session';
import { env, type Env } from './env';
import { AppError, ERROR_STATUS } from './errors';
import { describeError, logger } from './logger';
import { rateLimit } from './rateLimit';

const MAX_BODY_BYTES = 100 * 1024;
/** Far deeper than any form needs, and far shallower than what would exhaust the stack. */
const MAX_DEPTH = 20;

/** How many requests one address may make. */
export interface Limit {
  name: string;
  max: number;
  windowSec: number;
}
const DEFAULT_LIMIT: Limit = { name: 'api', max: 600, windowSec: 60 };

type Auth = 'user' | 'admin';
type Params = Record<string, string>;

/** What Next.js calls for a route. */
export type RouteHandler = (
  request: Request,
  context: { params: Promise<Record<string, string | string[] | undefined>> },
) => Promise<Response>;

interface Context<B, Q, A> {
  /** Null on routes without `auth`, even for someone who is logged in. */
  user: A extends Auth ? SessionUser : null;
  body: B;
  query: Q;
  params: Params;
  /** Of the request. */
  headers: Headers;
  /** Of the response. Add cookies here. */
  reply: Headers;
  /** Where the request came from, as a key for rate limits. */
  network: string;
}

/**
 * Wraps a route: checks origin, rate limit, login and input, then turns the
 * result or error into JSON. A body or query without a schema never reaches the
 * handler. Schemas must be `z.strictObject`.
 */
export function route<T, B = undefined, Q = undefined, A extends Auth | undefined = undefined>(
  opts: { body?: ZodType<B>; query?: ZodType<Q>; auth?: A; limit?: Limit },
  handler: (context: Context<B, Q, A>) => Promise<T>,
): RouteHandler {
  requireStrict(opts.body);
  requireStrict(opts.query);

  return async (request, context) => {
    const { headers } = request;
    const reply = new Headers({ 'Cache-Control': 'no-store' });
    try {
      checkOrigin(request);
      const { name, ...limit } = opts.limit ?? DEFAULT_LIMIT;
      const network = clientNetwork(headers);
      await rateLimit(name, network, limit);
      const user = opts.auth ? await requireUser(opts.auth, headers, reply) : null;
      const params = readParams(await context.params);
      const query = opts.query && parse(opts.query, readQuery(request.url));
      const body = opts.body && parse(opts.body, await readJson(request));
      const result = await handler({ user, params, query, body, headers, reply, network } as Context<B, Q, A>);
      return Response.json(result ?? null, { headers: reply });
    } catch (error) {
      return errorResponse(error, request, reply);
    }
  };
}

/** Throws unless every object in a schema, however deep, refuses unknown fields. */
function requireStrict(part: unknown, seen = new Set<unknown>()): void {
  if (typeof part !== 'object' || part === null || seen.has(part)) return;
  seen.add(part);
  if (part instanceof z.ZodType) {
    if (part instanceof z.ZodObject && !(part.def.catchall instanceof z.ZodNever)) {
      throw new Error('Use z.strictObject for route input, so that unknown fields are refused.');
    }
    // A definition holds every inner schema: a shape, options, items, a wrapped schema and so on.
    requireStrict(part instanceof z.ZodLazy ? part.unwrap() : part.def, seen);
  } else if (Array.isArray(part) || Object.getPrototypeOf(part) === Object.prototype) {
    for (const inner of Object.values(part)) requireStrict(inner, seen);
  }
}

function errorResponse(error: unknown, request: Request, headers: Headers): Response {
  const ref = randomUUID();
  const code: ErrorCode = error instanceof AppError ? error.code : 'INTERNAL';
  const details = error instanceof AppError ? error.details : undefined;
  if (code === 'INTERNAL') {
    logger.error('request_failed', {
      ref,
      method: request.method,
      path: hideShareKeys(new URL(request.url).pathname),
      error: describeError(error),
    });
  }
  const wait = code === 'RATE_LIMITED' && (details as { retryAfterSec?: number } | undefined)?.retryAfterSec;
  if (wait) headers.set('Retry-After', String(wait));
  return Response.json({ error: { code, details, ref } }, { status: ERROR_STATUS[code], headers });
}

/** The addresses this site is served from. */
export function allowedOrigins({ APP_URL, VERCEL_URL, VERCEL_BRANCH_URL }: Env): string[] {
  const vercel = [VERCEL_URL, VERCEL_BRANCH_URL].filter((host) => host !== undefined);
  return [new URL(APP_URL).origin, ...vercel.map((host) => `https://${host}`)];
}

function checkOrigin(request: Request): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const origin = request.headers.get('origin');
  if (origin === null || !allowedOrigins(env()).includes(origin)) throw new AppError('FORBIDDEN');
}

/**
 * The visitor's address, for rate limits. Vercel overwrites `x-forwarded-for`
 * with the address that connected to it, so visitors cannot choose it. Another
 * host must do the same. Next.js fills it in when there is no proxy.
 */
export function clientNetwork(headers: Headers): string {
  const address = headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return isIPv6(address) ? ipv6Network(address) : address;
}

/**
 * For limits on what costs a lot: of an IPv6 network, only the first 48 bits.
 * Many providers and hosts give that many addresses to one customer.
 */
export function widerNetwork(network: string): string {
  return network.endsWith('::/64') ? `${network.split(':').slice(0, 3).join(':')}::/48` : network;
}

/** The first 64 bits, because one customer usually has all addresses below them. */
function ipv6Network(address: string): string {
  // URLs write an address in one standard way, with at most one `::` for the longest run of zeros.
  const standard = new URL(`http://[${address.split('%')[0]}]`).hostname.slice(1, -1);
  const [start, end] = standard.split('::').map((part) => (part ? part.split(':') : []));
  const groups = end ? [...start, ...Array<string>(8 - start.length - end.length).fill('0'), ...end] : start;
  if (groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff') {
    // An IPv4 address written as IPv6.
    return groups
      .slice(6)
      .map((group) => parseInt(group, 16))
      .flatMap((pair) => [pair >> 8, pair & 255])
      .join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

async function requireUser(auth: Auth, headers: Headers, reply: Headers): Promise<SessionUser> {
  const user = await getSessionUser(headers, reply);
  if (!user) throw new AppError('LOGIN_REQUIRED');
  if (auth === 'admin' && user.role !== 'admin') throw new AppError('FORBIDDEN');
  return user;
}

/** PostgreSQL text cannot hold NUL characters or half of an emoji. Too much nesting is refused too. */
function isStorable(value: unknown, depth = 0): boolean {
  if (typeof value === 'string') return !value.includes('\0') && value.isWellFormed();
  if (typeof value !== 'object' || value === null) return true;
  return depth < MAX_DEPTH && Object.values(value).every((inner) => isStorable(inner, depth + 1));
}

function readParams(params: Record<string, string | string[] | undefined>): Params {
  if (!isStorable(params)) throw new AppError('NOT_FOUND');
  return params as Params;
}

function readQuery(url: string): Params {
  const query = new URL(url).searchParams;
  const repeated = [...new Set(query.keys())].filter((key) => query.getAll(key).length > 1);
  if (repeated.length > 0) badInput(repeated.map((path) => ({ path, code: 'repeated' })));
  return Object.fromEntries(query);
}

async function readJson(request: Request): Promise<unknown> {
  const text = await readText(request);
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError('BAD_INPUT');
  }
}

/** Stops reading as soon as the body is too large. */
async function readText(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString('utf8');
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new AppError('TOO_LARGE');
    }
    chunks.push(value);
  }
}

function parse<S>(schema: ZodType<S>, value: unknown): S {
  if (!isStorable(value)) throw new AppError('BAD_INPUT');
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  // Codes only: the browser chooses the words.
  return badInput(
    result.error.issues.flatMap((issue) => {
      const paths = issue.code === 'unrecognized_keys' ? issue.keys.map((key) => [...issue.path, key]) : [issue.path];
      return paths.map((path) => ({ path: path.join('.'), code: customCode(issue) ?? issue.code }));
    }),
  );
}

/** A schema's own checks can name their code: `{ code: 'custom', params: { code: 'too_common' } }`. */
function customCode(issue: z.core.$ZodIssue): string | undefined {
  return issue.code === 'custom' ? issue.params?.code : undefined;
}

export function badInput(issues: { path: string; code: string }[]): never {
  throw new AppError('BAD_INPUT', { issues });
}

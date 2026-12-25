import { AsyncLocalStorage } from 'node:async_hooks';
import { eq, getTableName, is, sql, Table } from 'drizzle-orm';
import { vi } from 'vitest';
import * as session from './auth/session';
import * as background from './background';
import { loadCatalogue } from './catalogue/load';
import { getDb, type Db } from './db/client';
import { migrateDatabase } from './db/migrate';
import * as schema from './db/schema';
import { env } from './env';
import type { RouteHandler } from './http';
import * as mailer from './mail/mailer';

/** Work that routes left for after their reply. `callRoute` finishes it before returning. */
const laterWork: (() => Promise<void>)[] = [];

/**
 * The migrated test database, emptied and with the catalogue loaded. `reset`
 * does the same again. Emails sent by the code under test appear in `mail`.
 */
export async function testDb(): Promise<{ db: Db; mail: mailer.Mail[]; reset(): Promise<void> }> {
  const url = env().DATABASE_URL;
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('Tests need a database whose name ends in _test.');
  await migrateDatabase(url);
  const db = getDb();
  const mail: mailer.Mail[] = [];
  const tables = Object.values(schema).filter((value) => is(value, Table));
  const names = sql.join(tables.map((table) => sql`app.${sql.identifier(getTableName(table))}`), sql`, `);
  const reset = async () => {
    mail.length = 0;
    laterWork.length = 0;
    vi.spyOn(background, 'afterReply').mockImplementation((work) => void laterWork.push(work));
    vi.spyOn(mailer, 'getMailer').mockReturnValue({ send: async (message) => void mail.push(message) });
    await db.execute(sql`truncate ${names}`);
    await loadCatalogue(db);
  };
  await reset();
  return { db, mail, reset };
}

const testUser = new AsyncLocalStorage<session.SessionUser>();
const realGetSessionUser = session.getSessionUser;

/** Logs a user in for one call by replacing `getSessionUser`, which only a test can do. */
async function asUser<T>(id: string, work: () => Promise<T>): Promise<T> {
  const { users } = schema;
  const [row] = await getDb().select().from(users).where(eq(users.id, id));
  if (!row) throw new Error(`No user ${id} in the test database.`);
  if (!vi.isMockFunction(session.getSessionUser)) {
    vi.spyOn(session, 'getSessionUser').mockImplementation(
      async (...args) => testUser.getStore() ?? realGetSessionUser(...args),
    );
  }
  const { name, email, emailVerified, role, currency, image } = row;
  return testUser.run({ id, name, email, emailConfirmed: emailVerified, role, currency, photoUrl: image }, work);
}

/**
 * Calls a route as the browser would. `user` is a user id. The method is POST
 * with a body and GET without, unless given. `origin: null` sends none.
 * `cookie` is a request header; `cookies` are the ones the route set.
 */
export async function callRoute(
  handler: RouteHandler,
  opts: {
    user?: string;
    method?: string;
    body?: unknown;
    query?: Record<string, string>;
    params?: Record<string, string>;
    origin?: string | null;
    cookie?: string;
    authorization?: string;
    /** The visitor's network address, for rate limits. */
    address?: string;
    /** What the browser asks for. */
    language?: string;
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests read many shapes
): Promise<{ status: number; json: any; cookies: string[] }> {
  const origin = opts.origin === undefined ? env().APP_URL : opts.origin;
  const url = new URL(`/api/v1/test?${new URLSearchParams(opts.query)}`, env().APP_URL);
  const request = new Request(url, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers: {
      'user-agent': 'Test Browser',
      ...(origin === null ? {} : { origin }),
      ...(opts.cookie === undefined ? {} : { cookie: opts.cookie }),
      ...(opts.authorization === undefined ? {} : { authorization: opts.authorization }),
      ...(opts.address === undefined ? {} : { 'x-forwarded-for': opts.address }),
      ...(opts.language === undefined ? {} : { 'accept-language': opts.language }),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const call = () => handler(request, { params: Promise.resolve(opts.params ?? {}) });
  const response = opts.user === undefined ? await call() : await asUser(opts.user, call);
  for (let work = laterWork.shift(); work; work = laterWork.shift()) await work();
  return { status: response.status, json: await response.json(), cookies: response.headers.getSetCookie() };
}

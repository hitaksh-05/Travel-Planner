import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import { env } from '../env';
import { describeError, logger } from '../logger';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema> & { $client: Pool };
/** What `db.transaction` passes to its function. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Any database that is not on this computer must prove who it is, over an
 * encrypted connection. `DATABASE_CA` holds its authority's certificate if that
 * is not a public one.
 */
export function connectionTo(url: string, ca = process.env.DATABASE_CA): PoolConfig {
  const address = new URL(url);
  if (LOCAL_HOSTS.includes(address.hostname)) return { connectionString: url };
  // These would replace the settings below, and `sslmode=no-verify` would trust anyone.
  for (const name of [...address.searchParams.keys()]) {
    if (/^(ssl|uselibpqcompat)/.test(name)) address.searchParams.delete(name);
  }
  // Some places keep the lines of a certificate as `\n`.
  return { connectionString: address.href, ssl: { rejectUnauthorized: true, ca: ca?.replaceAll('\\n', '\n') || undefined } };
}

/**
 * Do not use Drizzle's named prepared statements (`.prepare('name')`):
 * Supabase's transaction pooler gives each transaction a different connection.
 */
export function createDb(url: string, maxConnections = 5): Db {
  const pool = new Pool({
    ...connectionTo(url),
    max: maxConnections,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  // Without this, losing an idle connection would stop the server.
  pool.on('error', (error) => logger.warn('database_connection_lost', { error: describeError(error) }));
  return drizzle(pool, { schema, casing: 'snake_case' });
}

// Kept on `globalThis` so that reloading code in development does not open more pools.
const shared = globalThis as { appDb?: Db };

export function getDb(): Db {
  return (shared.appDb ??= createDb(env().DATABASE_URL));
}

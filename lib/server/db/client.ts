import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../env';
import { describeError, logger } from '../logger';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema> & { $client: Pool };
/** What `db.transaction` passes to its function. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Do not use Drizzle's named prepared statements (`.prepare('name')`):
 * Supabase's transaction pooler gives each transaction a different connection.
 */
export function createDb(url: string, maxConnections = 5): Db {
  const pool = new Pool({
    connectionString: url,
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

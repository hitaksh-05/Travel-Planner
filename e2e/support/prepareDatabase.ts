import { Client } from 'pg';
import { migrateDatabase } from '@/lib/server/db/migrate';
import { DATABASE_URL } from './settings';

/** Leaves an empty database with all its tables. */
async function main(): Promise<void> {
  const url = new URL(DATABASE_URL);
  const name = url.pathname.slice(1);
  if (!/^\w+_e2e$/.test(name)) throw new Error('Browser tests need a database whose name ends in _e2e.');

  const server = new URL(url);
  server.pathname = '/postgres';
  await using(server.href, async (client) => {
    const { rowCount } = await client.query('select from pg_database where datname = $1', [name]);
    if (rowCount === 0) await client.query(`create database ${name}`);
  });
  await using(url.href, (client) => client.query('drop schema if exists app cascade'));
  await migrateDatabase(url.href);
}

async function using(url: string, work: (client: Client) => Promise<unknown>): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

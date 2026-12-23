import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from './client';

const thisFile = fileURLToPath(import.meta.url);

/** Applies new migrations. Simultaneous calls take turns, so two releases cannot clash. */
export async function migrateDatabase(url: string): Promise<void> {
  // The lock belongs to a connection, so everything must use the same one.
  const db = createDb(url, 1);
  try {
    await db.execute(sql`select pg_advisory_lock(hashtext('globetrotter migrations'))`);
    // The history sits beside the tables: never in `public`, and included in backups of `app`.
    await migrate(db, {
      migrationsFolder: path.join(path.dirname(thisFile), 'migrations'),
      migrationsSchema: 'app',
      migrationsTable: '__migrations',
    });
  } finally {
    await db.$client.end();
  }
}

async function main(): Promise<void> {
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error('Missing environment variable: DIRECT_URL. See .env.example.');
  await migrateDatabase(url);
  console.log('Database is up to date.');
}

if (process.argv[1] === thisFile) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

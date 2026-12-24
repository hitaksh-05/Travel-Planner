import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { loadCatalogue } from '@/lib/server/catalogue/load';
import { loadTownFile } from '@/lib/server/catalogue/towns';
import { createDb, type Db } from '@/lib/server/db/client';
import { migrateDatabase } from '@/lib/server/db/migrate';
import { loadEnv } from '@/lib/server/env';
import { loadDemoTrip } from '@/lib/server/sharing/demoTrip';

const PRODUCTION_MARK = 'production';

/**
 * Prepares the database for the version that Vercel is about to build. Throws,
 * which stops the release, if a setting is missing or anything fails.
 *
 * A production release marks its database. A preview refuses a database with
 * that mark, so a mistake in the settings cannot change production.
 */
export async function prepareRelease(source: Record<string, string | undefined>): Promise<'ready' | 'skipped'> {
  const { VERCEL_ENV: target, DIRECT_URL } = source;
  if (target !== 'production' && target !== 'preview') {
    throw new Error('This prepares the database for a release on Vercel. Elsewhere use db:migrate and catalogue:load.');
  }
  // Previews are optional. Without a database one can be built, but answers with errors.
  if (target === 'preview' && !DIRECT_URL) return 'skipped';
  const settings = loadEnv({ ...source, NODE_ENV: 'production' });

  if (target === 'preview') {
    for (const url of [settings.DIRECT_URL, settings.DATABASE_URL]) {
      if (await withDb(url, isProduction)) {
        throw new Error('This preview is set to use the production database. Give it one of its own, or none.');
      }
    }
  } else {
    await withDb(settings.DIRECT_URL, markAsProduction);
  }
  await migrateDatabase(settings.DIRECT_URL);
  await withDb(settings.DIRECT_URL, async (db) => {
    await loadCatalogue(db);
    await loadTownFile(db);
    await loadDemoTrip(db);
  });
  return 'ready';
}

async function withDb<T>(url: string, work: (db: Db) => Promise<T>): Promise<T> {
  const db = createDb(url, 1);
  try {
    return await work(db);
  } finally {
    await db.$client.end();
  }
}

async function isProduction(db: Db): Promise<boolean> {
  const { rows } = await db.execute(sql`select obj_description(to_regnamespace('app'), 'pg_namespace') as mark`);
  return rows[0].mark === PRODUCTION_MARK;
}

async function markAsProduction(db: Db): Promise<void> {
  await db.execute(sql`create schema if not exists app`);
  await db.execute(sql`comment on schema app is ${sql.raw(`'${PRODUCTION_MARK}'`)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  prepareRelease(process.env)
    .then((result) =>
      console.log(
        result === 'ready'
          ? 'The database is ready for this version.'
          : 'No DIRECT_URL for this preview, so no database was changed.',
      ),
    )
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
}

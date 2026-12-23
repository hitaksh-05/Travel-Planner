import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/server/db/client';
import { route } from '@/lib/server/http';

/** Fails when the database cannot be reached. */
export const GET = route({}, async () => {
  await getDb().execute(sql`select 1`);
  return { ok: true };
});

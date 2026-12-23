import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

/**
 * Finds text ignoring case and accents. Pattern characters are escaped after
 * `unaccent`, because it can produce them (it turns `％` into `%`).
 */
export function contains(value: AnyPgColumn | SQL, text: string): SQL {
  const wanted = sql`regexp_replace(app.unaccent(${text.normalize('NFC')}), '([\\\\%_])', '\\\\\\1', 'g')`;
  return sql`app.unaccent(${value}) ilike '%' || ${wanted} || '%'`;
}

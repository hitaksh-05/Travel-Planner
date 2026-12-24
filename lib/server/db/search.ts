import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

/**
 * For the inside of a `like` pattern, without accents. Pattern characters are
 * escaped after `unaccent`, because it can produce them (it turns `％` into `%`).
 */
const wanted = (text: string): SQL =>
  sql`regexp_replace(app.unaccent(${text.normalize('NFC')}), '([\\\\%_])', '\\\\\\1', 'g')`;

/** Finds text ignoring case and accents. */
export function contains(value: AnyPgColumn | SQL, text: string): SQL {
  return sql`app.unaccent(${value}) ilike '%' || ${wanted(text)} || '%'`;
}

/**
 * Finds cities by a column like `cities.search`: one name per line, without
 * capitals and accents. `rank` puts whole names first, then beginnings of names.
 */
export function nameSearch(names: AnyPgColumn, text: string): { found: SQL; rank: SQL } {
  const plain = sql`lower(${wanted(text)})`;
  return {
    found: sql`${names} like '%' || ${plain} || '%'`,
    rank: sql`case when ${names} like E'%\\n' || ${plain} || E'\\n%' then 0 when ${names} like E'%\\n' || ${plain} || '%' then 1 else 2 end`,
  };
}

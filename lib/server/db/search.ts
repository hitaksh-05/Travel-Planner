import { and, or, sql, type SQL } from 'drizzle-orm';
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
 * Finds cities by a column like `cities.search`, which has one name per line,
 * then the state and the country on lines that start with a tab. All without
 * capitals, accents, dots and commas. Every word must be somewhere in it.
 * `rank` puts whole names first, then beginnings of names and all of a state or
 * country, then names followed by where they are ("Paris France").
 */
export function nameSearch(names: AnyPgColumn, words: string[]): { found: SQL; rank: SQL } {
  const plain = (text: string) => sql`lower(${wanted(text)})`;
  const isName = (text: string) => sql`${names} like E'%\\n' || ${plain(text)} || E'\\n%'`;
  const text = words.join(' ');
  const starts = words.slice(1).map((_, i) => isName(words.slice(0, i + 1).join(' ')));
  return {
    found: and(...words.map((word) => sql`${names} like '%' || ${plain(word)} || '%'`))!,
    rank: sql`case when ${isName(text)} then 0
      when ${names} like E'%\\n' || ${plain(text)} || '%' or ${names} like E'%\\n\\t' || ${plain(text)} || E'\\n%' then 1
      ${starts.length > 0 ? sql`when ${or(...starts)} then 2` : sql``}
      else 3 end`,
  };
}

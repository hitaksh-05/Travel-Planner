import { inArray } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { cities } from '../db/schema';
import { badInput } from '../http';

/** City ids by key. Unknown keys are left out. */
export async function findCityIds(tx: Tx, keys: string[]): Promise<Map<string, string>> {
  const rows = await tx.select({ key: cities.key, id: cities.id }).from(cities).where(inArray(cities.key, keys));
  return new Map(rows.map(({ key, id }) => [key, id]));
}

/** The id of each item's city. BAD_INPUT names the unknown ones by their place in `list`. */
export async function requireCityIds(tx: Tx, list: string, items: { cityKey: string }[]): Promise<string[]> {
  const ids = await findCityIds(tx, items.map(({ cityKey }) => cityKey));
  const unknown = items.flatMap(({ cityKey }, i) =>
    ids.has(cityKey) ? [] : [{ path: `${list}.${i}.cityKey`, code: 'unknown' }],
  );
  if (unknown.length > 0) badInput(unknown);
  return items.map(({ cityKey }) => ids.get(cityKey)!);
}

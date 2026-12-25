/** The fields of `after` that differ from `before`, so that saving never touches the others. */
export function changedFields<T extends object>(before: T, after: T): Partial<T> {
  const fields = (Object.keys(after) as (keyof T)[]).filter((name) => !isSame(before[name], after[name]));
  return Object.fromEntries(fields.map((name) => [name, after[name]])) as Partial<T>;
}

/** For plain data. The order of an object's fields does not matter. */
function isSame(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => isSame((a as Record<string, unknown>)[name], (b as Record<string, unknown>)[name]))
  );
}

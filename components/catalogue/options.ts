/** The different values in a list, in alphabetical order. */
export const distinct = (values: string[] = []): string[] => [...new Set(values)].sort((a, b) => a.localeCompare(b));

/** Country and region, but not "Europe · Europe". */
export const placeOf = ({ country, region }: { country: string; region: string }): string =>
  [...new Set([country, region])].join(' · ');

/** For a `SelectField` that filters. The first choice, with an empty value, filters nothing. */
export function filterOptions<T extends string>(all: string, values: readonly T[], label: (value: T) => string = (value) => value) {
  return [{ value: '', label: all }, ...values.map((value) => ({ value, label: label(value) }))];
}

/** A value from the address, or nothing if there is no such choice. */
export const oneOf = <T extends string>(values: readonly T[], value: string): T | '' =>
  values.find((known) => known === value) ?? '';

/** How many cities a list shows at most: without a search text, and with one. */
const MAX_CITIES = 60;
const MAX_FOUND = 30;
/** More only cost time. */
const MAX_WORDS = 8;

/**
 * The words to look for, without dots and commas: "Washington, D.C." is
 * "Washington" and "DC". None for a text too short to search with. Counts
 * letters, so that one emoji is one.
 */
export function searchWords(q = ''): string[] {
  const words = q.replaceAll('.', '').split(/[\s,]+/).filter(Boolean);
  return [...words.join('')].length < 2 ? [] : words.slice(0, MAX_WORDS);
}

export const cityLimit = (q?: string): number => (searchWords(q).length > 0 ? MAX_FOUND : MAX_CITIES);

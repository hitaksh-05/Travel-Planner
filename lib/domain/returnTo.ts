const BASE = 'https://site.invalid';

/**
 * The page to go to after logging in or following an emailed link, or null
 * unless it is a path on this site. Links can be forged, so check on every use.
 */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value?.startsWith('/') || value.length > 500 || !URL.canParse(value, BASE)) return null;
  const url = new URL(value, BASE);
  const path = url.pathname + url.search + url.hash;
  // Removing dots can leave `//other.site`, which browsers read as another site.
  return url.origin === BASE && !path.startsWith('//') ? path : null;
}

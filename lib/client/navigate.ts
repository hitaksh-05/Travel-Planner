/**
 * Loads a page afresh in place of the current one, so that Back does not lead to
 * it. For logging in and out: nothing in memory outlives the change of person.
 */
export function goTo(path: string): void {
  window.location.replace(path);
}

export function reload(): void {
  window.location.reload();
}

/** The current page as an address to return to. */
export function currentPage(): string {
  const { pathname, search } = window.location;
  return pathname + search;
}

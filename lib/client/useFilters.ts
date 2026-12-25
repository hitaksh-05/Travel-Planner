import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

/**
 * The filters of a list, by name. They are kept in the address too, so that
 * reloading, or logging in to save something, leads back to the same list.
 */
export function useFilters<T extends Record<string, string>>(none: T): [T, (changes: Partial<T>) => void] {
  const params = useSearchParams();
  const [filters, setFilters] = useState(
    () => Object.fromEntries(Object.keys(none).map((name) => [name, params.get(name) ?? none[name]])) as T,
  );
  const change = (changes: Partial<T>) => {
    const next = { ...filters, ...changes };
    setFilters(next);
    const query = new URLSearchParams(Object.entries(next).filter(([name, value]) => value !== none[name])).toString();
    window.history.replaceState(null, '', window.location.pathname + (query && `?${query}`));
  };
  return [filters, change];
}

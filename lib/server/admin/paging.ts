import type { Page } from '@/lib/domain/types';

/** Puts one page of a list together. `find` returns the rows after skipping `offset`, at most `limit`. */
export async function loadPage<T>(
  page: number,
  count: () => Promise<number>,
  find: (range: { limit: number; offset: number }) => Promise<T[]>,
  pageSize = 25,
): Promise<Page<T>> {
  const [total, items] = await Promise.all([count(), find({ limit: pageSize, offset: (page - 1) * pageSize })]);
  return { items, page, pageSize, total };
}

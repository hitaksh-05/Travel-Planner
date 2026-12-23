import type { Page } from '@/lib/domain/types';

const PAGE_SIZE = 25;

/** Puts one page of a list together. `find` returns the rows after skipping `offset`, at most `limit`. */
export async function loadPage<T>(
  page: number,
  count: () => Promise<number>,
  find: (range: { limit: number; offset: number }) => Promise<T[]>,
): Promise<Page<T>> {
  const [total, items] = await Promise.all([count(), find({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })]);
  return { items, page, pageSize: PAGE_SIZE, total };
}

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useGet, useKept, useSend, useSettled, type Loaded, type LoadedList } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import type { AdminOverview, Page } from '@/lib/domain/types';

export const useAdminOverview = (): Loaded<AdminOverview> => useGet([...queryKeys.admin, 'overview'], '/api/v1/admin/overview');

export interface PagedList<T> extends LoadedList<Page<T>> {
  goToPage(page: number): void;
}

/** A long list, one page at a time. Only cities can be searched, once typing pauses. */
export function useAdminList<T>(name: 'users' | 'cities' | 'itineraries', q = ''): PagedList<T> {
  const [page, setPage] = useState(1);
  const text = useSettled(q.trim());
  const [searched, setSearched] = useState(text);
  if (text !== searched) {
    setSearched(text);
    setPage(1);
  }
  const query = new URLSearchParams({ page: String(page), ...(text && { q: text }) }).toString();
  const list = useKept(useGet<Page<T>>([...queryKeys.admin, name, query], `/api/v1/admin/${name}?${query}`));
  const { data, updating } = list;
  // The last item of the last page may have been deleted.
  if (data && !updating && page > pageCount(data)) setPage(pageCount(data));
  return { ...list, goToPage: setPage };
}

export const pageCount = ({ total, pageSize }: Page<unknown>): number => Math.max(1, Math.ceil(total / pageSize));

/** Sends a change, then loads everything again, because lists for travellers may show it too. */
export function useAdminSend(): ReturnType<typeof useSend> {
  const client = useQueryClient();
  const send = useSend();
  return async (method, path, body) => {
    const answer = await send(method, path, body);
    void client.invalidateQueries();
    return answer as never;
  };
}

/** Which item has its form open, in place of the list. */
export function useEditing<T extends { key: string }>() {
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  const opener = useRef<string | null>(null);
  // Closing the form takes the focus with it. It goes back to the button that opened the form.
  useEffect(() => {
    if (editing) opener.current = editButtonId(editing);
    else if (opener.current) document.getElementById(opener.current)?.focus();
  }, [editing]);
  return { editing, edit: setEditing, close: () => setEditing(null) };
}

/** Gives the buttons that open the form the ids that `useEditing` looks for. */
export const editButtonId = (item: { key: string } | 'new'): string => (item === 'new' ? 'add' : `edit-${item.key}`);

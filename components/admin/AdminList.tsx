import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { WhenLoaded } from '@/components/ui/Feedback';
import { pageCount, type PagedList } from './useAdmin';

/** The rows of a long list, with buttons to its other pages. */
export function AdminList<T>({ list, row }: { list: PagedList<T>; row(item: T): ReactNode }) {
  const t = useTranslations('admin.pager');
  return (
    <WhenLoaded of={list}>
      {(data) => {
        const pages = pageCount(data);
        return (
          <div className="space-y-5">
            <ul className="divide-y divide-[var(--border-subtle)]">{data.items.map(row)}</ul>
            <nav aria-label={t('label')} className="flex flex-wrap items-center gap-3">
              <Button variant="outline" className="!px-4" busy={data.page <= 1} onClick={() => list.goToPage(data.page - 1)}>
                <ChevronLeft className="w-4 h-4" aria-hidden /> {t('previous')}
              </Button>
              <Button variant="outline" className="!px-4" busy={data.page >= pages} onClick={() => list.goToPage(data.page + 1)}>
                {t('next')} <ChevronRight className="w-4 h-4" aria-hidden />
              </Button>
              <p role="status" className="text-sm text-[var(--text-muted)]">
                {t('position', { page: data.page, pages, total: data.total })}
              </p>
            </nav>
          </div>
        );
      }}
    </WhenLoaded>
  );
}

/** One item: what it is on the left, what can be done with it on the right, or below on phones. */
export function Row({ name, details, children }: { name: string; details: ReactNode; children?: ReactNode }) {
  return (
    <li aria-label={name} className="py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-full">
        <p dir="auto" className="font-semibold text-sm break-words text-[var(--deep-forest)]">
          {name}
        </p>
        <div className="text-xs mt-1 break-words text-[var(--text-muted)]">{details}</div>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

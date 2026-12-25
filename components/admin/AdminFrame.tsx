'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { NotFoundPage } from '@/components/shell/NotFoundPage';
import { LoadError, Loading } from '@/components/ui/Feedback';
import { Page, PageTitle } from '@/components/ui/Page';
import { Tabs } from '@/components/ui/Tabs';
import { useMe } from '@/lib/client/queries';

const SECTIONS = {
  overview: '/admin',
  users: '/admin/users',
  cities: '/admin/cities',
  itineraries: '/admin/itineraries',
} as const;

/** Around every admin page. For anyone else there is no such page; the server refuses them in any case. */
export function AdminFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('admin');
  const pathname = usePathname();
  const { me, error, retry } = useMe();
  if (error) {
    return (
      <Page>
        <PageTitle city="london" title={t('title')} />
        <LoadError error={error} retry={retry} />
      </Page>
    );
  }
  if (!me) return <Loading />;
  if (me.role !== 'admin') return <NotFoundPage />;
  return (
    <Page>
      <PageTitle city="london" eyebrow={t('eyebrow')} title={t('title')} />
      <Tabs
        label={t('sections')}
        tabs={(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).map((name) => ({
          href: SECTIONS[name],
          label: t(`tabs.${name}`),
          current: pathname === SECTIONS[name],
        }))}
      />
      {children}
    </Page>
  );
}

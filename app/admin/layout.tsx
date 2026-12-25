import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { Texts } from '@/components/texts/Texts';
import { getLocale } from 'next-intl/server';
import { loadTexts } from '@/lib/server/texts';

export async function generateMetadata(): Promise<Metadata> {
  const en = await loadTexts(await getLocale(), 'admin');
  return { title: en.admin.pageTitle };
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Texts of={['explore', 'catalogue', 'admin']}>
      <AdminFrame>{children}</AdminFrame>
    </Texts>
  );
}

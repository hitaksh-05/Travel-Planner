import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { AdminTexts } from '@/components/admin/AdminTexts';
import en from '@/messages/en.admin.json';

export const metadata: Metadata = { title: en.admin.pageTitle };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <AdminTexts>
      <AdminFrame>{children}</AdminFrame>
    </AdminTexts>
  );
}

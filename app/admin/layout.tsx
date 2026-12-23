import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminFrame } from '@/components/admin/AdminFrame';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.admin.pageTitle };

export default function Layout({ children }: { children: ReactNode }) {
  return <AdminFrame>{children}</AdminFrame>;
}

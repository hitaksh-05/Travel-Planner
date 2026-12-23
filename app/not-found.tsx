import type { Metadata } from 'next';
import { NotFoundPage } from '@/components/shell/NotFoundPage';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.notFound.pageTitle };

export default function NotFound() {
  return <NotFoundPage />;
}

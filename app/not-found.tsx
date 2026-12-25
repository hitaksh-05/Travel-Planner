import type { Metadata } from 'next';
import { NotFoundPage } from '@/components/shell/NotFoundPage';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('notFound'))('pageTitle') };
}

export default function NotFound() {
  return <NotFoundPage />;
}

import type { Metadata } from 'next';
import { Dashboard } from '@/components/trips/Dashboard';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.dashboard.pageTitle };

export default function Page() {
  return <Dashboard />;
}

import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal/LegalPage';
import en from '@/messages/en.server.json';

const { title, description } = en.legal.disclosure;
export const metadata: Metadata = { title, description };

export default function Page() {
  return <LegalPage page="disclosure" />;
}

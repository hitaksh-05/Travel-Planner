import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal/LegalPage';
import legal from '@/messages/en.legal.json';

const { title, description } = legal.disclosure;
export const metadata: Metadata = { title, description };

export default function Page() {
  return <LegalPage page="disclosure" />;
}

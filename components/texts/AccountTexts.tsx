'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.account.json';
import { AddTexts } from './AddTexts';

export function AccountTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

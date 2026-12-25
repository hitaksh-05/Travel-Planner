'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.shared.json';
import { AddTexts } from './AddTexts';

export function SharedTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

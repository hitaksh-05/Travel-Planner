'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.explore.json';
import { AddTexts } from './AddTexts';

export function ExploreTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

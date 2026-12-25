'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.catalogue.json';
import { AddTexts } from './AddTexts';

export function CatalogueTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

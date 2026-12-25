'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.trips.json';
import { AddTexts } from './AddTexts';

export function TripsTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

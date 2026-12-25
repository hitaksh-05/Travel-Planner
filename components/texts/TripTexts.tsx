'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.trip.json';
import { AddTexts } from './AddTexts';

export function TripTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

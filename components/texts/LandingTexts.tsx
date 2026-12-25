'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.landing.json';
import { AddTexts } from './AddTexts';

export function LandingTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

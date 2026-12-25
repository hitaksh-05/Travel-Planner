'use client';

import type { ReactNode } from 'react';
import texts from '@/messages/en.profile.json';
import { AddTexts } from './AddTexts';

export function ProfileTexts({ children }: { children: ReactNode }) {
  return <AddTexts texts={texts}>{children}</AddTexts>;
}

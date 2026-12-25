'use client';

import type { ReactNode } from 'react';
import { AddTexts } from '@/components/texts/AddTexts';
import { CatalogueTexts } from '@/components/texts/CatalogueTexts';
import { ExploreTexts } from '@/components/texts/ExploreTexts';
import admin from '@/messages/en.admin.json';

/** Adds the texts of the admin pages, and those of cities and journeys that they also show. */
export function AdminTexts({ children }: { children: ReactNode }) {
  return (
    <ExploreTexts>
      <CatalogueTexts>
        <AddTexts texts={admin}>{children}</AddTexts>
      </CatalogueTexts>
    </ExploreTexts>
  );
}

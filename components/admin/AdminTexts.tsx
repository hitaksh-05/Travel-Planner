'use client';

import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import admin from '@/messages/en.admin.json';
import en from '@/messages/en.json';

const texts = { ...en, ...admin };

/** Adds the texts of the admin pages, which other pages do not load. */
export function AdminTexts({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en" messages={texts} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

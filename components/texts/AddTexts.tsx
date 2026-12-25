'use client';

import { NextIntlClientProvider, useLocale, useMessages, type Messages } from 'next-intl';
import type { ReactNode } from 'react';
import { merged, remember } from '@/lib/client/texts';

/**
 * Adds texts to those around it, so that a page loads only the texts that it
 * shows. A group that both have keeps the entries of both.
 */
export function AddTexts({ texts, children }: { texts: object; children: ReactNode }) {
  const locale = useLocale();
  const outer = useMessages() as unknown as Record<string, unknown>;
  if (typeof window !== 'undefined') remember(locale, texts);
  return (
    <NextIntlClientProvider locale={locale} messages={merged(outer, texts as Record<string, unknown>) as unknown as Messages} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

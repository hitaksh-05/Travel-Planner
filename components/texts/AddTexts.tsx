'use client';

import { NextIntlClientProvider, useMessages, type Messages } from 'next-intl';
import type { ReactNode } from 'react';

type Branch = Record<string, unknown>;

function merged(outer: Branch, added: Branch): Branch {
  const all = { ...outer };
  for (const [key, value] of Object.entries(added)) {
    const has = all[key];
    all[key] = typeof has === 'object' && typeof value === 'object' ? merged(has as Branch, value as Branch) : value;
  }
  return all;
}

/**
 * Adds texts to those around it, so that a page or a part of one loads only the
 * texts that it shows. A group that both have keeps the entries of both.
 */
export function AddTexts({ texts, children }: { texts: object; children: ReactNode }) {
  const all = merged(useMessages() as unknown as Branch, texts as Branch);
  return (
    <NextIntlClientProvider locale="en" messages={all as unknown as Messages} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

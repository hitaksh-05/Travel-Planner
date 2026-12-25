'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider, type Messages } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { StatusProvider } from '@/components/ui/Status';
import { createQueryClient } from '@/lib/client/queryClient';
import { remember } from '@/lib/client/texts';
import type { Locale } from '@/lib/domain/locale';
import { ServiceWorker } from './ServiceWorker';
import { Session } from './Session';

/** What every page can rely on: texts, data, messages at the bottom, and knowing who is logged in. */
export function Providers({ locale, texts, children }: { locale: Locale; texts: object; children: ReactNode }) {
  const [client] = useState(createQueryClient);
  if (typeof window !== 'undefined') remember(locale, texts);
  return (
    <NextIntlClientProvider locale={locale} messages={texts as Messages} timeZone="UTC">
      <QueryClientProvider client={client}>
        <StatusProvider>
          <Session>{children}</Session>
          <ServiceWorker />
        </StatusProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

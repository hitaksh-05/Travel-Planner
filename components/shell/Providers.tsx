'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { StatusProvider } from '@/components/ui/Status';
import { createQueryClient } from '@/lib/client/queryClient';
import en from '@/messages/en.json';
import { Session } from './Session';

/** What every page can rely on: texts, data, messages at the bottom, and knowing who is logged in. */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return (
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <QueryClientProvider client={client}>
        <StatusProvider>
          <Session>{children}</Session>
        </StatusProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

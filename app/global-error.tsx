'use client';

import { NextIntlClientProvider } from 'next-intl';
import type { ComponentProps } from 'react';
import en from '@/messages/en.json';
import ErrorPage from './error';
import './globals.css';

/** For errors in the layout itself. It replaces everything, so it brings its own texts and styles. */
export default function GlobalError(props: ComponentProps<typeof ErrorPage>) {
  return (
    <html lang="en">
      <body>
        <title>{en.crash.title}</title>
        <NextIntlClientProvider locale="en" messages={{ crash: en.crash }} timeZone="UTC">
          <main>
            <ErrorPage {...props} />
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

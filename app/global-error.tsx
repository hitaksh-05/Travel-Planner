'use client';

import { NextIntlClientProvider } from 'next-intl';
import type { ComponentProps } from 'react';
import { crashTexts } from '@/lib/client/texts';
import ErrorPage from './error';
import './globals.css';

/**
 * For errors in the layout itself. It replaces everything, so it brings its own
 * styles. Its texts are those that the page had, or English if it had none yet.
 */
export default function GlobalError(props: ComponentProps<typeof ErrorPage>) {
  const { locale, crash } = crashTexts();
  return (
    <html lang={locale}>
      <body>
        <title>{crash.title}</title>
        <NextIntlClientProvider locale={locale} messages={{ crash }} timeZone="UTC">
          <main>
            <ErrorPage {...props} />
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

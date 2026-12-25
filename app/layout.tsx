import type { Metadata, Viewport } from 'next';
import { getLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { Providers } from '@/components/shell/Providers';
import { loadTexts } from '@/lib/server/texts';
import './globals.css';

export const viewport: Viewport = { themeColor: '#10261F' };

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const { name, title, titleTemplate, description } = (await loadTexts(locale, 'common')).site;
  return {
    title: { default: title, template: titleTemplate },
    description,
    // The language is in the address, because browsers ask for it without cookies.
    manifest: `/manifest.webmanifest?lang=${locale}`,
    appleWebApp: { title: name },
    openGraph: { title, description, siteName: name, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body className="min-h-screen antialiased">
        <Providers locale={locale} texts={await loadTexts(locale, 'common')}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}

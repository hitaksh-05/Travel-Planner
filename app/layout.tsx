import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { Providers } from '@/components/shell/Providers';
import en from '@/messages/en.json';
import './globals.css';

const { name, title, titleTemplate, description } = en.site;

export const metadata: Metadata = {
  title: { default: title, template: titleTemplate },
  description,
  openGraph: { title, description, siteName: name, type: 'website' },
  twitter: { card: 'summary_large_image', title, description },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}

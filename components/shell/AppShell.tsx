'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Depth } from '@/components/landing/Depth';
import { ConfirmEmailBar } from './ConfirmEmailBar';
import { Footer } from './Footer';
import { Header } from './Header';

/** Account pages fill the window and have their own way back. */
const WITHOUT_SHELL = ['/login', '/signup', '/forgot-password', '/reset-password', '/confirm-email', '/join', '/friend'];

/** The header, footer and messages around every page. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('site');
  const pathname = usePathname();
  if (WITHOUT_SHELL.includes(pathname)) return <main>{children}</main>;

  const landing = pathname === '/';
  return (
    <div className="min-h-screen flex flex-col">
      <a href="#content" className="skip-link">
        {t('skip')}
      </a>
      <Depth />
      <Header landing={landing} />
      {!landing && <ConfirmEmailBar />}
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer dark={landing} />
    </div>
  );
}

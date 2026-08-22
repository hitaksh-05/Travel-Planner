'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AppNav } from '@/components/AppNav';
import { AppFooter } from '@/components/AppFooter';

// Pages that manage their own navigation (immersive experiences & dedicated auth views)
const STANDALONE_PAGES = ['/', '/login', '/signup'];

export function ConditionalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStandalone = STANDALONE_PAGES.includes(pathname);

  if (isStandalone) {
    // Landing page renders its own floating nav inside
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <AppNav />
      <main className="flex-1">{children}</main>
      <AppFooter />
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';

export function AppFooter() {
  return (
    <footer
      className="border-t py-10"
      style={{
        background: 'var(--warm-ivory)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        {/* Brand */}
        <Link href="/" className="font-display text-xl font-bold" style={{ color: 'var(--deep-forest)' }}>
          GlobeTrotter
        </Link>

        {/* Links */}
        <div className="flex items-center gap-6 text-sm" style={{ color: 'var(--text-muted)' }}>
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <Link href="/terms" className="hover:underline">Terms</Link>
          <Link href="/dashboard" className="hover:underline">Dashboard</Link>
          <a href="mailto:hello@globetrotter.io" className="hover:underline flex items-center gap-1">
            <Mail className="w-3.5 h-3.5" /> Contact
          </a>
        </div>

        {/* Copyright */}
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          © 2026 GlobeTrotter. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

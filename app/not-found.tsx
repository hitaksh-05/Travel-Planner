'use client';

import React from 'react';
import Link from 'next/link';
import { Compass, MapPin, RotateCcw } from 'lucide-react';

export default function NotFound() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-6"
      style={{ background: 'var(--warm-ivory)' }}
    >
      <div className="text-center space-y-10 max-w-lg">
        {/* Large compass illustration */}
        <div className="flex items-center justify-center">
          <div
            className="w-32 h-32 rounded-full flex items-center justify-center"
            style={{ background: 'var(--ivory-dim)', border: '2px solid var(--border-subtle)' }}
          >
            <Compass
              className="w-16 h-16 animate-spin-slow"
              style={{ color: 'var(--deep-forest)', opacity: 0.6 }}
            />
          </div>
        </div>

        {/* Copy */}
        <div className="space-y-4">
          <p
            className="text-xs font-semibold tracking-[0.2em] uppercase"
            style={{ color: 'var(--terracotta)' }}
          >
            404 — Off the Route
          </p>
          <h1
            className="font-display text-5xl sm:text-6xl font-bold leading-tight"
            style={{ color: 'var(--deep-forest)', letterSpacing: '-0.02em' }}
          >
            Looks like you&apos;ve
            <br />
            <em style={{ fontStyle: 'italic' }}>wandered off route.</em>
          </h1>
          <p className="text-lg" style={{ color: 'var(--text-secondary)' }}>
            The page you&apos;re looking for doesn&apos;t exist or has been moved.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/" className="btn-primary text-sm px-8 py-3.5 rounded-xl">
            <MapPin className="w-4 h-4" /> Back to GlobeTrotter
          </Link>
          <Link href="/dashboard" className="btn-dark text-sm px-8 py-3.5 rounded-xl">
            <RotateCcw className="w-4 h-4" /> Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

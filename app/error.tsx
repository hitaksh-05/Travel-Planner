'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, Compass } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('App Error Boundary caught:', error);
  }, [error]);

  return (
    <div
      className="min-h-[75vh] flex items-center justify-center px-4 py-16"
      style={{ background: 'var(--warm-ivory)' }}
    >
      <div
        className="max-w-md w-full text-center space-y-6 p-8 sm:p-12 rounded-3xl shadow-xl"
        style={{ background: 'white', border: '1px solid var(--border-subtle)' }}
      >
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-md"
          style={{ background: 'rgba(184,107,75,0.12)', color: 'var(--terracotta)' }}
        >
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span
            className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full"
            style={{ background: 'var(--sand-light)', color: 'var(--text-secondary)' }}
          >
            System Turbulence
          </span>
          <h1 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>
            Something went off track
          </h1>
          <p className="text-xs max-w-sm mx-auto leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {error.message || 'An unexpected error occurred while loading this workspace.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="btn-primary text-xs px-5 py-2.5 rounded-xl justify-center"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="btn-dark text-xs px-5 py-2.5 rounded-xl justify-center"
          >
            <Compass className="w-4 h-4" />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

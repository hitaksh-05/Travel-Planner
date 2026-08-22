import React from 'react';
import Link from 'next/link';
import { FileText, ArrowLeft } from 'lucide-react';

export const metadata = {
  title: 'Terms of Service — GlobeTrotter',
  description: 'GlobeTrotter terms of service, platform rules, and user guidelines.',
};

export default function TermsPage() {
  return (
    <div className="min-h-screen py-12" style={{ background: 'var(--warm-ivory)' }}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold"
          style={{ color: 'var(--deep-forest)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>

        <div
          className="rounded-3xl p-8 sm:p-12 shadow-xl space-y-6"
          style={{ background: 'white', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="p-3 rounded-2xl"
              style={{ background: 'var(--sand-light)', color: 'var(--deep-forest)' }}
            >
              <FileText className="w-7 h-7" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>
                Terms of Service
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Effective Date: August 2026</p>
            </div>
          </div>

          <div className="text-xs sm:text-sm leading-relaxed space-y-4" style={{ color: 'var(--text-secondary)' }}>
            <p>
              Welcome to GlobeTrotter. By accessing or using our travel planning platform, you agree to comply with and be bound by these Terms of Service.
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              1. Account Responsibility
            </h3>
            <p>
              You are responsible for maintaining the confidentiality of your login credentials and for all activities that occur under your account.
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              2. Acceptable Use
            </h3>
            <p>
              You agree not to use the platform for any unlawful purpose, to reverse engineer the application architecture, or to attempt unauthorized access to other users' private travel workspaces.
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              3. Public Sharing & User Content
            </h3>
            <p>
              When you mark a trip as Public, you grant other travelers permission to view and clone your itinerary into their personal workspaces.
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              4. Disclaimers
            </h3>
            <p>
              Estimated activity durations and hotel/food costs are provided for planning and estimation purposes. Users are advised to confirm actual prices directly with local providers and airlines.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

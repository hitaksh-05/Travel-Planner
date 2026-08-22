import React from 'react';
import Link from 'next/link';
import { ShieldCheck, ArrowLeft } from 'lucide-react';

export const metadata = {
  title: 'Privacy Policy — GlobeTrotter',
  description: 'GlobeTrotter privacy policy, data protection, and cookie information.',
};

export default function PrivacyPage() {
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
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>
                Privacy Policy
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Effective Date: August 2026</p>
            </div>
          </div>

          <div className="text-xs sm:text-sm leading-relaxed space-y-4" style={{ color: 'var(--text-secondary)' }}>
            <p>
              At GlobeTrotter, we value your privacy and are committed to protecting your personal travel itineraries, authentication credentials, and trip planning data.
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              1. Information We Collect
            </h3>
            <p>
              We collect the information you provide when creating an account (name, email address, password hash) and the trip details you construct (destination stops, customized activities, timeline schedules, and budget allocations).
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              2. How We Use Your Data
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>To manage your personalized multi-city travel itineraries.</li>
              <li>To secure your account sessions using encrypted HTTP-only JWT cookies.</li>
              <li>To calculate real-time budget analytics and smart cost optimizations.</li>
              <li>To enable public itinerary sharing only when you explicitly designate a trip as Public.</li>
            </ul>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              3. Data Security & Storage
            </h3>
            <p>
              All passwords are encrypted with bcrypt prior to database storage. Access tokens are stored in secure, HttpOnly, SameSite-compliant cookies that are protected from client-side script interception.
            </p>

            <h3 className="font-display text-base font-bold pt-2" style={{ color: 'var(--deep-forest)' }}>
              4. Contact & Inquiries
            </h3>
            <p>
              For privacy-related questions or data deletion requests, please contact our support team at{' '}
              <span className="font-semibold" style={{ color: 'var(--terracotta)' }}>privacy@globetrotter.io</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

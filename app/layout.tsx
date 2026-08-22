import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/context/AuthContext';
import { ConditionalLayout } from '@/components/ConditionalLayout';

export const metadata: Metadata = {
  title: {
    default: 'GlobeTrotter — Plan less. Travel more.',
    template: '%s — GlobeTrotter',
  },
  description:
    'An immersive multi-city travel planning experience. Build day-by-day itineraries, track budgets in real time, and share your journey with a single link.',
  keywords: ['travel planner', 'multi-city trip', 'itinerary builder', 'budget travel', 'travel maps', 'trip sharing'],
  authors: [{ name: 'GlobeTrotter' }],
  openGraph: {
    title: 'GlobeTrotter — Plan less. Travel more.',
    description: 'Build personalized multi-city itineraries with real-time budgets, interactive maps, and shareable trip pages.',
    url: 'https://globetrotter.io',
    siteName: 'GlobeTrotter',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GlobeTrotter — Plan less. Travel more.',
    description: 'An immersive travel planning platform.',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen antialiased" style={{ backgroundColor: 'var(--background)', color: 'var(--foreground)' }}>
        <AuthProvider>
          <ConditionalLayout>{children}</ConditionalLayout>
        </AuthProvider>
      </body>
    </html>
  );
}

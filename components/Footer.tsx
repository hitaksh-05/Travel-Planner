import React from 'react';
import Link from 'next/link';
import { Compass, Sparkles } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-[#022018] text-stone-300 pt-12 pb-8 border-t border-emerald-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand Info */}
          <div className="md:col-span-1 space-y-3">
            <div className="flex items-center gap-2 text-white">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-emerald-950 flex items-center justify-center font-bold">
                <Compass className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-lg tracking-tight">GlobeTrotter</span>
            </div>
            <p className="text-xs text-stone-400 leading-relaxed">
              Personalized multi-city travel planning platform. Plan less, travel more, and create unforgettable adventures around the globe with persistent MongoDB sync.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider mb-3">Product</h4>
            <ul className="space-y-2 text-xs">
              <li><Link href="/dashboard" className="hover:text-amber-300 transition-colors">Dashboard</Link></li>
              <li><Link href="/trips" className="hover:text-amber-300 transition-colors">My Trips</Link></li>
              <li><Link href="/trips/new" className="hover:text-amber-300 transition-colors">Create New Trip</Link></li>
              <li><Link href="/profile" className="hover:text-amber-300 transition-colors">Saved Cities & Profile</Link></li>
            </ul>
          </div>

          {/* Top Destinations */}
          <div>
            <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider mb-3">Top Destinations</h4>
            <ul className="space-y-2 text-xs text-stone-400">
              <li>Paris & French Riviera</li>
              <li>Tokyo & Kyoto, Japan</li>
              <li>Rome & Amalfi Coast, Italy</li>
              <li>Bali & Ubud, Indonesia</li>
            </ul>
          </div>

          {/* Technology */}
          <div>
            <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider mb-3">Production Architecture</h4>
            <p className="text-xs text-stone-400 mb-3">
              Full-stack Next.js App Router, JWT authentication with HTTP-only cookies, MongoDB Atlas persistence, Recharts, and 3D Three.js globe.
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs text-amber-300 bg-emerald-950 px-2.5 py-1 rounded-md border border-emerald-800">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Engineered for Travelers</span>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-emerald-900/80 flex flex-col sm:flex-row items-center justify-between text-xs text-stone-400 gap-4">
          <p>© {new Date().getFullYear()} GlobeTrotter Inc. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-amber-300 transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-amber-300 transition-colors">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

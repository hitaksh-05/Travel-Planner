'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore } from '@/lib/store';
import { CurrencyCode } from '@/types';
import {
  Compass,
  Calendar,
  User as UserIcon,
  Plus,
  Menu,
  X,
  Globe,
  LogOut,
  FolderHeart,
  LogIn,
} from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout, updateUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = isAuthenticated
    ? [
        { name: 'Dashboard', href: '/dashboard', icon: Compass },
        { name: 'My Trips', href: '/trips', icon: Calendar },
        { name: 'Saved Cities', href: '/profile?tab=saved', icon: FolderHeart },
        { name: 'Profile', href: '/profile', icon: UserIcon },
      ]
    : [
        { name: 'Home', href: '/', icon: Compass },
        { name: 'Explore Cities', href: '/#destinations', icon: Globe },
        { name: 'Preview', href: '/#workspace-preview', icon: Calendar },
      ];

  const handleCurrencyChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateUser({ currency: e.target.value as CurrencyCode });
  };

  const handleQuickNewTrip = () => {
    if (!isAuthenticated) {
      router.push('/login?redirect=/trips/new');
      return;
    }
    router.push('/trips/new');
  };

  return (
    <header className="sticky top-0 z-50 bg-[#064E3B]/95 backdrop-blur-md border-b border-emerald-800 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-400 to-amber-500 flex items-center justify-center text-emerald-950 font-bold shadow-md shadow-amber-500/20 group-hover:scale-105 transition-transform duration-200">
              <Compass className="w-6 h-6 animate-spin-slow" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-white flex items-center gap-1.5">
                GlobeTrotter
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-900 text-amber-300 font-bold border border-emerald-700">
                  PRO
                </span>
              </span>
              <span className="text-[10px] uppercase tracking-wider text-emerald-200 block -mt-1 font-medium">
                Plan less. Travel more.
              </span>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.name}
                  href={link.href}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-emerald-800 text-amber-300 shadow-xs'
                      : 'text-emerald-100 hover:text-white hover:bg-emerald-900/60'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-amber-300' : 'text-emerald-300'}`} />
                  {link.name}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="hidden md:flex items-center gap-3">
            {/* Currency Selector */}
            <div className="flex items-center gap-1.5 bg-emerald-900/80 px-2.5 py-1.5 rounded-xl text-xs text-emerald-200 border border-emerald-700">
              <Globe className="w-3.5 h-3.5 text-amber-300" />
              <select
                value={user?.currency || 'INR'}
                onChange={handleCurrencyChange}
                className="bg-transparent font-semibold focus:outline-hidden cursor-pointer text-white"
              >
                <option value="INR" className="bg-stone-900 text-white">INR (₹)</option>
                <option value="USD" className="bg-stone-900 text-white">USD ($)</option>
                <option value="EUR" className="bg-stone-900 text-white">EUR (€)</option>
                <option value="GBP" className="bg-stone-900 text-white">GBP (£)</option>
              </select>
            </div>

            {/* Quick Create Trip Button */}
            <button
              onClick={handleQuickNewTrip}
              className="flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 px-4 py-2 rounded-xl text-sm font-bold shadow-md shadow-amber-400/20 hover:shadow-lg transition-all duration-200 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Create Trip</span>
            </button>

            {/* Auth Buttons or User Profile */}
            {isAuthenticated && user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-emerald-700">
                <Link href="/profile" className="flex items-center gap-2 group" title={user.name}>
                  <img
                    src={user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80'}
                    alt={user.name}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-400/60 group-hover:ring-amber-300 transition-all"
                  />
                </Link>
                <button
                  onClick={() => logout()}
                  title="Log out"
                  className="p-1.5 rounded-lg hover:bg-emerald-900 text-emerald-300 hover:text-white transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-2 border-l border-emerald-700">
                <Link
                  href="/login"
                  className="px-3.5 py-1.5 rounded-xl text-sm font-semibold text-emerald-100 hover:text-white hover:bg-emerald-900 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="px-3.5 py-1.5 bg-emerald-900 hover:bg-emerald-800 border border-emerald-600 rounded-xl text-sm font-semibold text-amber-300 transition-all"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 text-emerald-200 hover:text-white rounded-lg hover:bg-emerald-900"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#032D22] border-b border-emerald-800 px-4 pt-2 pb-4 space-y-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-stone-200 hover:bg-emerald-900 hover:text-white font-medium"
              >
                <Icon className="w-5 h-5 text-amber-400" />
                {link.name}
              </Link>
            );
          })}

          <div className="pt-3 border-t border-emerald-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-emerald-300 font-medium">
              <span>Currency:</span>
              <select
                value={user?.currency || 'INR'}
                onChange={handleCurrencyChange}
                className="bg-emerald-900 px-2 py-1 rounded-md text-white border border-emerald-700"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>

            {isAuthenticated ? (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="flex items-center gap-1.5 text-xs text-rose-300 bg-rose-950/60 border border-rose-800/80 px-3 py-1.5 rounded-lg font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-1.5 text-xs text-amber-300 bg-emerald-900 border border-emerald-700 px-3 py-1.5 rounded-lg font-semibold"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

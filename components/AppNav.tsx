'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { CurrencyCode } from '@/types';
import { Menu, X, LogOut, Plus } from 'lucide-react';

export function AppNav() {
  const pathname = usePathname();
  const { user, isAuthenticated, logout, updateUser } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = isAuthenticated
    ? [
        { label: 'Explore', href: '/explore' },
        { label: 'Itineraries', href: '/itineraries' },
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'My Trips', href: '/trips' },
        { label: 'Profile', href: '/profile' },
        ...(user?.role === 'admin' ? [{ label: 'Admin', href: '/admin' }] : []),
      ]
    : [
        { label: 'Home', href: '/' },
      ];

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <>
      <header
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'shadow-sm border-b'
            : ''
        }`}
        style={{
          backgroundColor: scrolled ? 'rgba(245,241,232,0.97)' : 'var(--warm-ivory)',
          borderColor: 'var(--border-subtle)',
          backdropFilter: scrolled ? 'blur(12px)' : 'none',
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">

            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 group">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black"
                style={{ backgroundColor: 'var(--deep-forest)', color: 'var(--warm-ivory)' }}
              >
                GT
              </div>
              <span
                className="font-display text-xl font-bold tracking-tight"
                style={{ color: 'var(--deep-forest)' }}
              >
                GlobeTrotter
              </span>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  style={{
                    color: isActive(link.href) ? 'var(--deep-forest)' : 'var(--text-secondary)',
                    backgroundColor: isActive(link.href) ? 'var(--sand-light)' : 'transparent',
                    fontWeight: isActive(link.href) ? '600' : '400',
                  }}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            {/* Right Controls */}
            <div className="hidden md:flex items-center gap-3">
              {isAuthenticated && user ? (
                <>
                  {/* Currency */}
                  <select
                    value={user.currency || 'INR'}
                    onChange={(e) => updateUser({ currency: e.target.value as CurrencyCode })}
                    className="text-xs font-medium px-2 py-1 rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--ivory-dim)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <option value="INR">₹ INR</option>
                    <option value="USD">$ USD</option>
                    <option value="EUR">€ EUR</option>
                    <option value="GBP">£ GBP</option>
                  </select>

                  {/* New Trip */}
                  <Link
                    href="/trips/new"
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
                    style={{ backgroundColor: 'var(--terracotta)', color: 'var(--warm-ivory)' }}
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Trip</span>
                  </Link>

                  {/* Avatar + logout */}
                  <div className="flex items-center gap-2 pl-2 border-l" style={{ borderColor: 'var(--border)' }}>
                    <Link href="/profile" title={user.name}>
                      <img
                        src={user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80'}
                        alt={user.name}
                        className="w-8 h-8 rounded-full object-cover"
                        style={{ border: '2px solid var(--soft-sand)' }}
                      />
                    </Link>
                    <button
                      onClick={() => logout()}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 transition-colors"
                      title="Log out"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Sign In
                  </Link>
                  <Link href="/signup" className="btn-primary text-sm py-2 px-5">
                    Plan a Trip
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile toggle */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden p-2 rounded-lg"
              style={{ color: 'var(--text-secondary)' }}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 flex flex-col pt-16"
          style={{ backgroundColor: 'var(--warm-ivory)' }}
        >
          <nav className="flex flex-col p-6 gap-1 flex-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="px-4 py-3 rounded-xl text-base font-medium"
                style={{
                  color: isActive(link.href) ? 'var(--deep-forest)' : 'var(--text-secondary)',
                  backgroundColor: isActive(link.href) ? 'var(--sand-light)' : 'transparent',
                }}
              >
                {link.label}
              </Link>
            ))}

            <div className="mt-auto pt-6 border-t space-y-3" style={{ borderColor: 'var(--border)' }}>
              {isAuthenticated ? (
                <>
                  <Link
                    href="/trips/new"
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary w-full justify-center"
                  >
                    <Plus className="w-4 h-4" /> New Trip
                  </Link>
                  <button
                    onClick={() => { setMobileOpen(false); logout(); }}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium"
                    style={{ color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                  >
                    <LogOut className="w-4 h-4" /> Log Out
                  </button>
                </>
              ) : (
                <>
                  <Link href="/login" onClick={() => setMobileOpen(false)} className="btn-dark w-full justify-center">
                    Sign In
                  </Link>
                  <Link href="/signup" onClick={() => setMobileOpen(false)} className="btn-primary w-full justify-center">
                    Plan a Trip
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </>
  );
}

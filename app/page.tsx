'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useAuth } from '@/lib/context/AuthContext';
import { ArrowRight, Menu, X, LogOut, MapPin, Calendar, DollarSign, Share2, ChevronDown } from 'lucide-react';

// Lazy-load 3D globe
const ImmersiveGlobe = dynamic(
  () => import('@/components/ImmersiveGlobe').then((m) => m.ImmersiveGlobe),
  { ssr: false, loading: () => <GlobeLoadingState /> }
);

function GlobeLoadingState() {
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: '#10261F' }}>
      <div className="text-center space-y-4">
        <div
          className="w-14 h-14 rounded-full border-2 mx-auto animate-spin-slow"
          style={{ borderColor: 'rgba(216,200,170,0.2)', borderTopColor: '#D8C8AA' }}
        />
        <p className="text-xs tracking-widest uppercase" style={{ color: 'rgba(216,200,170,0.6)' }}>Loading world…</p>
      </div>
    </div>
  );
}

/* ── Floating Landing Nav ───────────────────────────────────── */
function LandingNav() {
  const { isAuthenticated, user, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <nav
      className="fixed top-0 inset-x-0 z-50 transition-all duration-500"
      style={{
        background: scrolled ? 'rgba(16,38,31,0.92)' : 'transparent',
        backdropFilter: scrolled ? 'blur(16px)' : 'none',
        borderBottom: scrolled ? '1px solid rgba(216,200,170,0.1)' : 'none',
      }}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <span className="font-display text-xl font-bold tracking-tight" style={{ color: '#F5F1E8' }}>
              GlobeTrotter
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-6">
            <a href="#explore" className="text-sm font-medium transition-colors" style={{ color: 'rgba(245,241,232,0.7)' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#F5F1E8')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(245,241,232,0.7)')}>
              Explore
            </a>
            <a href="#journey" className="text-sm font-medium transition-colors" style={{ color: 'rgba(245,241,232,0.7)' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#F5F1E8')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(245,241,232,0.7)')}>
              Build a Journey
            </a>
            {isAuthenticated ? (
              <>
                <Link href="/dashboard" className="text-sm font-medium" style={{ color: 'rgba(245,241,232,0.7)' }}>
                  Dashboard
                </Link>
                <button onClick={() => logout()} className="text-sm" style={{ color: 'rgba(245,241,232,0.5)' }}>
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm font-medium" style={{ color: 'rgba(245,241,232,0.7)' }}>
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="text-sm font-semibold px-5 py-2 rounded-full transition-all"
                  style={{ background: 'var(--terracotta)', color: '#F5F1E8' }}
                >
                  Start Planning
                </Link>
              </>
            )}
          </div>

          {/* Mobile */}
          <button onClick={() => setMobileOpen(!mobileOpen)} style={{ color: '#F5F1E8' }} className="md:hidden">
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden px-6 pb-6 pt-2 space-y-3" style={{ background: 'rgba(16,38,31,0.97)' }}>
          <a href="#explore" onClick={() => setMobileOpen(false)} className="block py-2 text-sm" style={{ color: '#D8C8AA' }}>Explore</a>
          <a href="#journey" onClick={() => setMobileOpen(false)} className="block py-2 text-sm" style={{ color: '#D8C8AA' }}>Build a Journey</a>
          {isAuthenticated ? (
            <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="block py-2 text-sm" style={{ color: '#D8C8AA' }}>Dashboard</Link>
          ) : (
            <>
              <Link href="/login" onClick={() => setMobileOpen(false)} className="block py-2 text-sm" style={{ color: '#D8C8AA' }}>Sign In</Link>
              <Link href="/signup" onClick={() => setMobileOpen(false)} className="btn-primary w-full justify-center text-sm">Start Planning</Link>
            </>
          )}
        </div>
      )}
    </nav>
  );
}

/* ── SECTION 1 — Enter the World ────────────────────────────── */
function HeroSection() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 200);
    return () => clearTimeout(t);
  }, []);

  return (
    <section className="relative w-full min-h-screen overflow-hidden" style={{ background: '#10261F' }}>
      {/* Full-screen 3D Canvas */}
      <div className="absolute inset-0 z-0">
        <ImmersiveGlobe />
      </div>

      {/* Dark vignette edges */}
      <div className="absolute inset-0 z-10 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(16,38,31,0.85) 100%)' }} />

      {/* Bottom fade into next section */}
      <div className="absolute bottom-0 left-0 right-0 h-40 z-10 pointer-events-none"
        style={{ background: 'linear-gradient(to bottom, transparent, #10261F)' }} />

      {/* Centered editorial copy */}
      <div className="relative z-20 flex flex-col items-center justify-center min-h-screen text-center px-6 pb-24">
        <div className={`transition-all duration-1000 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          <p
            className="text-xs font-semibold tracking-[0.25em] uppercase mb-6"
            style={{ color: 'rgba(216,200,170,0.7)' }}
          >
            A travel planning experience
          </p>

          <h1
            className="font-display text-6xl sm:text-8xl lg:text-[7rem] font-bold leading-none mb-6"
            style={{ color: '#F5F1E8', letterSpacing: '-0.03em', lineHeight: '0.95' }}
          >
            Plan less.
            <br />
            <em className="not-italic" style={{ color: '#D8C8AA' }}>Travel more.</em>
          </h1>

          <p
            className="text-base sm:text-lg max-w-xl mx-auto leading-relaxed mb-10"
            style={{ color: 'rgba(216,200,170,0.75)' }}
          >
            Build a multi-city trip, discover what to do, keep an eye on your budget,
            and share the finished plan — all in one place.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/signup" className="btn-primary text-base px-8 py-3.5 rounded-xl">
              Start Planning
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#explore"
              className="btn-ghost-ivory text-base px-8 py-3.5 rounded-xl"
            >
              Explore the World
            </a>
          </div>
        </div>

        {/* Scroll indicator */}
        <a
          href="#explore"
          className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 transition-opacity"
          style={{ color: 'rgba(216,200,170,0.5)' }}
        >
          <span className="text-xs tracking-widest uppercase">Scroll</span>
          <ChevronDown className="w-5 h-5 animate-bounce" />
        </a>
      </div>
    </section>
  );
}

/* ── SECTION 2 — Destinations ────────────────────────────────── */
const FEATURED = [
  {
    name: 'Rome',
    country: 'Italy',
    tagline: 'History, food, and streets worth getting lost in.',
    image: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=85',
    lat: '41.9°N', lng: '12.5°E',
  },
  {
    name: 'Tokyo',
    country: 'Japan',
    tagline: 'Bustling neighborhoods, quiet temples, incredible food.',
    image: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1200&q=85',
    lat: '35.7°N', lng: '139.7°E',
  },
  {
    name: 'Paris',
    country: 'France',
    tagline: 'Art, cafés, architecture, and long evenings.',
    image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=85',
    lat: '48.9°N', lng: '2.4°E',
  },
];

function ExploreSection() {
  const [active, setActive] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setActive((a) => (a + 1) % FEATURED.length);
    }, 3500);
    return () => clearInterval(interval);
  }, []);

  const dest = FEATURED[active];

  return (
    <section
      id="explore"
      ref={sectionRef}
      className="relative min-h-screen flex items-center overflow-hidden"
      style={{ background: '#10261F' }}
    >
      {/* Full-bleed background image */}
      <div className="absolute inset-0 z-0 transition-all duration-700">
        <img
          key={dest.name}
          src={dest.image}
          alt={dest.name}
          className="w-full h-full object-cover animate-fade-in"
          style={{ opacity: 0.28 }}
        />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to right, rgba(16,38,31,0.98) 40%, rgba(16,38,31,0.4))' }} />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-16 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center py-24">
        {/* Left: editorial text */}
        <div className="space-y-10">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase mb-4 font-medium" style={{ color: 'rgba(216,200,170,0.6)' }}>
              Featured Destinations
            </p>
            <h2
              className="font-display text-6xl sm:text-7xl font-bold leading-none mb-3"
              style={{ color: '#F5F1E8', letterSpacing: '-0.03em' }}
            >
              {dest.name}
            </h2>
            <p className="text-sm font-medium mb-2" style={{ color: '#B86B4B' }}>{dest.country}</p>
            <p className="text-xl leading-relaxed max-w-md" style={{ color: 'rgba(216,200,170,0.8)' }}>
              "{dest.tagline}"
            </p>
          </div>

          {/* Coordinates */}
          <div className="flex items-center gap-2 text-xs" style={{ color: 'rgba(216,200,170,0.4)' }}>
            <MapPin className="w-3.5 h-3.5" />
            <span>{dest.lat} · {dest.lng}</span>
          </div>

          {/* Destination switcher */}
          <div className="flex items-center gap-3">
            {FEATURED.map((f, i) => (
              <button
                key={f.name}
                onClick={() => setActive(i)}
                className="text-sm font-medium transition-all px-4 py-2 rounded-full"
                style={{
                  background: i === active ? 'var(--terracotta)' : 'rgba(216,200,170,0.1)',
                  color: i === active ? '#F5F1E8' : 'rgba(216,200,170,0.5)',
                  border: '1px solid',
                  borderColor: i === active ? 'var(--terracotta)' : 'rgba(216,200,170,0.15)',
                }}
              >
                {f.name}
              </button>
            ))}
          </div>
        </div>

        {/* Right: destination card */}
        <div className="relative">
          <div
            key={dest.name}
            className="rounded-3xl overflow-hidden shadow-2xl animate-fade-up"
            style={{ border: '1px solid rgba(216,200,170,0.1)' }}
          >
            <img src={dest.image} alt={dest.name} className="w-full h-72 object-cover" />
            <div className="p-6" style={{ background: 'rgba(16,38,31,0.97)' }}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>{dest.name}</h3>
                  <p className="text-xs mt-0.5" style={{ color: '#B86B4B' }}>{dest.country}</p>
                </div>
                <Link
                  href="/trips/new"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all"
                  style={{ background: 'var(--terracotta)', color: '#F5F1E8' }}
                >
                  Add to Trip
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'rgba(216,200,170,0.7)' }}>
                {dest.tagline}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── SECTION 3 — Build a Journey ─────────────────────────────── */
const JOURNEY_STOPS = [
  { city: 'Rome',     country: 'Italy',   dates: '12 — 15 Sep', days: 3, acts: 8,  color: '#B86B4B', image: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=600&q=80' },
  { city: 'Florence', country: 'Italy',   dates: '15 — 18 Sep', days: 3, acts: 6,  color: '#D8A87A', image: 'https://images.unsplash.com/photo-1529260830199-42c24126f198?auto=format&fit=crop&w=600&q=80' },
  { city: 'Venice',   country: 'Italy',   dates: '18 — 20 Sep', days: 2, acts: 5,  color: '#C89060', image: 'https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=600&q=80' },
  { city: 'Paris',    country: 'France',  dates: '20 — 22 Sep', days: 2, acts: 7,  color: '#A86840', image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=600&q=80' },
];

function JourneySection() {
  return (
    <section
      id="journey"
      className="py-24"
      style={{ background: 'var(--warm-ivory)' }}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-16">
        <div className="mb-16">
          <p className="text-xs tracking-[0.2em] uppercase mb-4 font-medium" style={{ color: 'var(--text-muted)' }}>
            Section 3
          </p>
          <h2
            className="font-display text-5xl sm:text-6xl font-bold leading-tight"
            style={{ color: 'var(--deep-forest)', letterSpacing: '-0.03em' }}
          >
            Build a journey,
            <br />
            <em style={{ fontStyle: 'italic', color: 'var(--terracotta)' }}>stop by stop.</em>
          </h2>
          <p className="mt-4 text-lg max-w-xl" style={{ color: 'var(--text-secondary)' }}>
            This is a real trip — not a mockup. Add cities, assign activities, track your budget.
          </p>
        </div>

        {/* Stop chain */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-0">
          {JOURNEY_STOPS.map((stop, i) => (
            <div key={stop.city} className="relative flex flex-col">
              {/* Connecting line */}
              {i < JOURNEY_STOPS.length - 1 && (
                <div
                  className="absolute top-20 right-0 w-full h-px z-10 hidden lg:block"
                  style={{ background: 'linear-gradient(to right, var(--soft-sand), transparent)', top: '80px' }}
                />
              )}

              <div
                className="m-3 rounded-2xl overflow-hidden border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'white',
                }}
              >
                <img src={stop.image} alt={stop.city} className="w-full h-36 object-cover" />
                <div className="p-5">
                  {/* Stop number */}
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-3"
                    style={{ background: stop.color, color: '#F5F1E8' }}
                  >
                    {i + 1}
                  </div>
                  <h3 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>{stop.city}</h3>
                  <p className="text-xs mb-3" style={{ color: 'var(--terracotta)' }}>{stop.country}</p>

                  <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{stop.dates}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 text-center">✦</span>
                      <span>{stop.acts} activities</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Link href="/trips/new" className="btn-dark inline-flex text-base px-8 py-3.5 rounded-xl">
            Build This Trip
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── SECTION 4 — Budget ──────────────────────────────────────── */
const BUDGET_CATS = [
  { label: 'Accommodation', pct: 38, val: 31200 },
  { label: 'Transport',     pct: 22, val: 18040 },
  { label: 'Activities',    pct: 18, val: 14760 },
  { label: 'Food',          pct: 15, val: 12300 },
  { label: 'Other',         pct: 7,  val: 5740 },
];

function BudgetSection() {
  return (
    <section className="py-24" style={{ background: 'var(--deep-forest)' }}>
      <div className="max-w-7xl mx-auto px-6 lg:px-16 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
        {/* Left */}
        <div className="space-y-8">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase mb-4 font-medium" style={{ color: 'rgba(216,200,170,0.5)' }}>
              Real-time Budget
            </p>
            <h2 className="font-display text-5xl sm:text-6xl font-bold leading-none" style={{ color: '#F5F1E8', letterSpacing: '-0.03em' }}>
              Know your
              <br />
              <em style={{ fontStyle: 'italic', color: 'var(--terracotta)' }}>numbers.</em>
            </h2>
          </div>
          <p className="text-lg leading-relaxed" style={{ color: 'rgba(216,200,170,0.7)' }}>
            Track spending by category. The optimizer flags overruns before they become problems.
          </p>

          {/* Big number */}
          <div className="space-y-1">
            <p className="text-xs tracking-widest uppercase" style={{ color: 'rgba(216,200,170,0.4)' }}>Trip Budget</p>
            <p className="font-display text-6xl font-bold" style={{ color: '#F5F1E8' }}>₹1,00,000</p>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-4 border-t" style={{ borderColor: 'rgba(216,200,170,0.1)' }}>
            <div>
              <p className="text-xs" style={{ color: 'rgba(216,200,170,0.4)' }}>Estimated</p>
              <p className="font-display text-2xl font-bold" style={{ color: '#D8C8AA' }}>₹82,040</p>
            </div>
            <div>
              <p className="text-xs" style={{ color: 'rgba(216,200,170,0.4)' }}>Remaining</p>
              <p className="font-display text-2xl font-bold" style={{ color: '#B86B4B' }}>₹17,960</p>
            </div>
            <div>
              <p className="text-xs" style={{ color: 'rgba(216,200,170,0.4)' }}>Per Day</p>
              <p className="font-display text-2xl font-bold" style={{ color: '#D8C8AA' }}>₹8,204</p>
            </div>
          </div>
        </div>

        {/* Right: category bars */}
        <div
          className="rounded-3xl p-8 space-y-5"
          style={{ background: 'rgba(245,241,232,0.04)', border: '1px solid rgba(216,200,170,0.1)' }}
        >
          {BUDGET_CATS.map((cat) => (
            <div key={cat.label} className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium" style={{ color: '#D8C8AA' }}>{cat.label}</span>
                <span className="text-xs font-semibold" style={{ color: 'rgba(216,200,170,0.6)' }}>
                  ₹{cat.val.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2 rounded-full" style={{ background: 'rgba(216,200,170,0.1)' }}>
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${cat.pct}%`,
                    background: `linear-gradient(to right, #B86B4B, #D8A87A)`,
                  }}
                />
              </div>
              <p className="text-xs text-right" style={{ color: 'rgba(216,200,170,0.35)' }}>{cat.pct}%</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── SECTION 5 — Your Day ────────────────────────────────────── */
const ITINERARY_ITEMS = [
  { time: '08:00', title: 'Breakfast at Campo de\' Fiori', type: 'Food', duration: '1 hr' },
  { time: '10:00', title: 'Colosseum & Roman Forum', type: 'Sightseeing', duration: '3 hrs' },
  { time: '13:30', title: 'Lunch — Trastevere', type: 'Food', duration: '1.5 hrs' },
  { time: '16:00', title: 'Vatican Museums & Sistine Chapel', type: 'Culture', duration: '2.5 hrs' },
  { time: '20:00', title: 'Dinner — Prati neighbourhood', type: 'Food', duration: '2 hrs' },
];

function ItinerarySection() {
  return (
    <section className="py-24" style={{ background: 'var(--warm-ivory)' }}>
      <div className="max-w-7xl mx-auto px-6 lg:px-16 grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
        {/* Left */}
        <div>
          <p className="text-xs tracking-[0.2em] uppercase mb-4 font-medium" style={{ color: 'var(--text-muted)' }}>
            Day-by-Day Itinerary
          </p>
          <h2 className="font-display text-5xl sm:text-6xl font-bold leading-tight mb-6" style={{ color: 'var(--deep-forest)', letterSpacing: '-0.03em' }}>
            Every day,
            <br />
            <em style={{ fontStyle: 'italic', color: 'var(--terracotta)' }}>planned perfectly.</em>
          </h2>
          <p className="text-lg leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Schedule activities by time slot, reorder freely, and see gaps in your day at a glance.
          </p>
        </div>

        {/* Right: timeline */}
        <div className="space-y-3">
          {ITINERARY_ITEMS.map((item, i) => (
            <div
              key={i}
              className="flex items-start gap-5 p-5 rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ background: 'white', border: '1px solid var(--border-subtle)' }}
            >
              {/* Time */}
              <div className="shrink-0 text-right w-14">
                <p className="font-mono text-sm font-semibold" style={{ color: 'var(--terracotta)' }}>{item.time}</p>
              </div>

              {/* Separator dot */}
              <div className="flex flex-col items-center shrink-0 pt-1">
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--terracotta)' }} />
                {i < ITINERARY_ITEMS.length - 1 && (
                  <div className="w-px flex-1 mt-1 min-h-8" style={{ background: 'var(--border-subtle)' }} />
                )}
              </div>

              {/* Content */}
              <div>
                <p className="font-semibold text-sm" style={{ color: 'var(--dark-charcoal)' }}>{item.title}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ background: 'var(--sand-light)', color: 'var(--text-secondary)' }}
                  >
                    {item.type}
                  </span>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.duration}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── SECTION 6 — Share ───────────────────────────────────────── */
function ShareSection() {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="py-24" style={{ background: '#10261F' }}>
      <div className="max-w-4xl mx-auto px-6 lg:px-16 text-center">
        <p className="text-xs tracking-[0.2em] uppercase mb-6 font-medium" style={{ color: 'rgba(216,200,170,0.5)' }}>
          Share your journey
        </p>
        <h2 className="font-display text-5xl sm:text-6xl font-bold mb-4" style={{ color: '#F5F1E8', letterSpacing: '-0.03em' }}>
          One link.
          <br />
          <em style={{ fontStyle: 'italic', color: '#D8C8AA' }}>Beautifully shared.</em>
        </h2>
        <p className="text-lg mb-12" style={{ color: 'rgba(216,200,170,0.6)' }}>
          Publish your itinerary as a public travel story. Anyone can copy it to their own workspace.
        </p>

        {/* Trip card mockup */}
        <div
          className="rounded-3xl overflow-hidden mx-auto max-w-lg shadow-2xl text-left"
          style={{ border: '1px solid rgba(216,200,170,0.15)' }}
        >
          <img
            src="https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=800&q=80"
            alt="Europe Escape"
            className="w-full h-52 object-cover"
            style={{ opacity: 0.7 }}
          />
          <div className="p-8" style={{ background: 'rgba(16,38,31,0.97)' }}>
            <div className="mb-4">
              <h3 className="font-display text-3xl font-bold" style={{ color: '#F5F1E8' }}>Europe Escape</h3>
              <p className="text-sm mt-1" style={{ color: '#B86B4B' }}>
                Rome · Florence · Venice · Paris
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs mb-6" style={{ color: 'rgba(216,200,170,0.5)' }}>
              <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> 12 — 22 September</span>
              <span>·</span>
              <span>23 activities</span>
              <span>·</span>
              <span>₹82,040 estimated</span>
            </div>

            <div className="flex gap-3">
              <Link href="/signup" className="btn-primary flex-1 justify-center text-sm py-3 rounded-xl">
                Copy This Trip
              </Link>
              <button
                onClick={handleCopy}
                className="px-5 py-3 rounded-xl text-sm font-medium transition-colors"
                style={{
                  background: 'rgba(216,200,170,0.08)',
                  color: '#D8C8AA',
                  border: '1px solid rgba(216,200,170,0.15)',
                }}
              >
                {copied ? '✓ Copied' : <Share2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Final CTA ────────────────────────────────────────────────── */
function FinalCTA() {
  return (
    <section className="py-28" style={{ background: 'var(--warm-ivory)' }}>
      <div className="max-w-3xl mx-auto px-6 text-center space-y-8">
        <h2
          className="font-display text-5xl sm:text-6xl font-bold leading-tight"
          style={{ color: 'var(--deep-forest)', letterSpacing: '-0.03em' }}
        >
          Your next adventure
          <br />
          <em style={{ fontStyle: 'italic', color: 'var(--terracotta)' }}>starts here.</em>
        </h2>
        <p className="text-lg" style={{ color: 'var(--text-secondary)' }}>
          Sign up free and build your first multi-city trip in minutes.
        </p>
        <Link href="/signup" className="btn-primary text-base px-10 py-4 rounded-xl inline-flex">
          Start Planning Free
          <ArrowRight className="w-5 h-5" />
        </Link>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          No credit card required · Free forever on the core plan
        </p>
      </div>
    </section>
  );
}

/* ── Landing Footer ──────────────────────────────────────────── */
function LandingFooter() {
  return (
    <footer className="py-12 border-t" style={{ background: 'var(--deep-forest)', borderColor: 'rgba(216,200,170,0.1)' }}>
      <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <span className="font-display text-lg font-bold" style={{ color: '#F5F1E8' }}>GlobeTrotter</span>
        <div className="flex items-center gap-6 text-xs" style={{ color: 'rgba(216,200,170,0.4)' }}>
          <Link href="/privacy" className="hover:opacity-80">Privacy</Link>
          <Link href="/terms" className="hover:opacity-80">Terms</Link>
          <Link href="/login" className="hover:opacity-80">Sign In</Link>
        </div>
        <p className="text-xs" style={{ color: 'rgba(216,200,170,0.3)' }}>
          © 2026 GlobeTrotter
        </p>
      </div>
    </footer>
  );
}

/* ── Page Export ─────────────────────────────────────────────── */
export default function LandingPage() {
  return (
    <>
      <LandingNav />
      <main>
        <HeroSection />
        <ExploreSection />
        <JourneySection />
        <BudgetSection />
        <ItinerarySection />
        <ShareSection />
        <FinalCTA />
      </main>
      <LandingFooter />
    </>
  );
}

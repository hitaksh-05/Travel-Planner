'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore, formatCurrency, SEED_CITIES } from '@/lib/store';
import { TripCard } from '@/components/TripCard';
import { Plus, ArrowRight, MapPin, Calendar, DollarSign, Bookmark, BookmarkCheck, Compass, WalletCards } from 'lucide-react';

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { trips, savedDestinations, toggleSaveDestination } = useGlobeTrotterStore();

  const totalTripsCount = trips.length;
  const savedCount = savedDestinations.length;
  const totalBudget = trips.reduce((s, t) => s + (t.budget || 0), 0);
  const totalCities = new Set(trips.flatMap((t) => t.stops.map((s) => s.cityId))).size;

  const recentTrips = trips.slice(0, 6);
  const recommendedCities = SEED_CITIES.slice(0, 4);

  const handleCreateTrip = () => router.push('/trips/new');

  return (
    <div
      className="min-h-screen py-10"
      style={{ background: 'var(--warm-ivory)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

        {/* ── Header greeting ───────────────────────────────── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
          <div>
            <p className="text-sm font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
              Welcome back
            </p>
            <h1
              className="font-display text-4xl sm:text-5xl font-bold"
              style={{ color: 'var(--deep-forest)', letterSpacing: '-0.02em' }}
            >
              {user?.name?.split(' ')[0] || 'Explorer'}
            </h1>
          </div>

          <button
            onClick={handleCreateTrip}
            className="btn-primary text-sm px-6 py-3 rounded-xl"
          >
            <Plus className="w-4 h-4" />
              Plan New Trip
          </button>
        </div>

        {/* ── Stats ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Trips Planned', value: totalTripsCount, icon: Calendar },
            { label: 'Cities Visited', value: totalCities, icon: MapPin },
            { label: 'Total Budget', value: formatCurrency(totalBudget, user?.currency), icon: DollarSign },
            { label: 'Saved Cities', value: savedCount, icon: Bookmark },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-2xl p-6 transition-all hover:-translate-y-0.5 hover:shadow-md"
              style={{ background: 'white', border: '1px solid var(--border-subtle)' }}
            >
              <p className="text-xs font-medium uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
                {label}
              </p>
              <p className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* ── Trips section ─────────────────────────────────── */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>
              My Trips
            </h2>
            <Link
              href="/trips"
              className="flex items-center gap-1 text-sm font-medium"
              style={{ color: 'var(--terracotta)' }}
            >
              View all <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentTrips.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recentTrips.map((trip) => (
                <TripCard key={trip.id} trip={trip} currency={user?.currency} />
              ))}
            </div>
          ) : (
            <div
              className="rounded-3xl p-14 text-center border-2 border-dashed"
              style={{ borderColor: 'var(--border)' }}
            >
              <p className="font-display text-2xl mb-2" style={{ color: 'var(--deep-forest)' }}>
                No trips yet
              </p>
              <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
                Start planning your next adventure.
              </p>
              <button onClick={handleCreateTrip} className="btn-primary text-sm px-6 py-2.5 rounded-xl">
                <Plus className="w-4 h-4" /> Plan New Trip
              </button>
            </div>
          )}
        </div>

        {/* ── Recommended destinations ──────────────────────── */}
        <div className="space-y-6">
            <h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>
              Recommended Destinations
            </h2>
            <Link href="/explore" className="flex items-center gap-1 text-sm font-semibold" style={{ color: 'var(--terracotta)' }}>
              Explore more <ArrowRight className="w-4 h-4" />
            </Link>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommendedCities.map((city) => (
              <Link
                key={city.id}
                href="/trips/new"
                className="group relative rounded-2xl overflow-hidden block"
                style={{ height: '220px' }}
              >
                <img
                  src={city.image}
                  alt={city.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.9) 30%, transparent)' }} />
                <button
                  onClick={(event) => { event.preventDefault(); toggleSaveDestination(city.id); }}
                  className="absolute top-3 right-3 p-2 rounded-full"
                  title={savedDestinations.some((saved) => saved.cityId === city.id) ? 'Remove from saved' : 'Save destination'}
                  style={{ background: 'rgba(16,38,31,0.75)', color: '#F5F1E8' }}
                >
                  {savedDestinations.some((saved) => saved.cityId === city.id) ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                </button>
                <div className="absolute bottom-4 left-4">
                  <h3 className="font-display text-xl font-bold" style={{ color: '#F5F1E8' }}>{city.name}</h3>
                  <p className="text-xs" style={{ color: '#D8C8AA' }}>{city.country}</p>
                  <p className="text-xs mt-1 line-clamp-1" style={{ color: 'rgba(245,241,232,0.7)' }}>{city.description}</p>
                  <p className="text-xs mt-1 font-semibold" style={{ color: '#D8C8AA' }}>From {formatCurrency(city.dailyAvgCost, user?.currency)} / day</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-3xl p-7" style={{ background: 'var(--deep-forest)', color: '#F5F1E8' }}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em]" style={{ color: 'var(--soft-sand)' }}>Upcoming trip</p>
                <h2 className="font-display text-3xl font-bold mt-2">{trips[0]?.name || 'Your next chapter starts here'}</h2>
                <p className="text-sm mt-2" style={{ color: 'rgba(245,241,232,0.65)' }}>{trips[0] ? `${trips[0].startDate} to ${trips[0].endDate}` : 'Build a route, set a budget, and make it yours.'}</p>
              </div>
              <Compass className="w-8 h-8" style={{ color: 'var(--terracotta-light)' }} />
            </div>
            <Link href={trips[0] ? `/trips/${trips[0].id}` : '/trips/new'} className="btn-primary mt-6 text-sm px-5 py-2.5 rounded-xl">
              {trips[0] ? 'Open itinerary' : 'Start planning'} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="rounded-3xl p-7" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
            <WalletCards className="w-6 h-6 mb-4" style={{ color: 'var(--terracotta)' }} />
            <p className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Budget snapshot</p>
            <p className="font-display text-3xl font-bold mt-2" style={{ color: 'var(--deep-forest)' }}>{formatCurrency(totalBudget, user?.currency)}</p>
            <p className="text-sm mt-2" style={{ color: 'var(--text-muted)' }}>{totalTripsCount ? 'Across your planned trips' : 'No trip budgets yet'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

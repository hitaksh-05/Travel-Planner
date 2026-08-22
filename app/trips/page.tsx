'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore } from '@/lib/store';
import { TripStatus } from '@/types';
import { TripCard } from '@/components/TripCard';
import { Plus, Search } from 'lucide-react';

export default function MyTripsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { trips } = useGlobeTrotterStore();

  const [status, setStatus] = useState<'all' | TripStatus>('all');
  const [query, setQuery] = useState('');

  const filtered = trips.filter((t) => {
    const matchStatus = status === 'all' || t.status === status;
    const matchQuery =
      t.name.toLowerCase().includes(query.toLowerCase()) ||
      t.description.toLowerCase().includes(query.toLowerCase());
    return matchStatus && matchQuery;
  });

  const handleCreate = () => router.push('/trips/new');

  const STATUS_TABS: Array<'all' | TripStatus> = ['all', 'upcoming', 'ongoing', 'completed'];

  return (
    <div className="min-h-screen py-10" style={{ background: 'var(--warm-ivory)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
          <div>
            <p className="text-sm mb-1" style={{ color: 'var(--text-muted)' }}>Your itineraries</p>
            <h1 className="font-display text-5xl font-bold" style={{ color: 'var(--deep-forest)', letterSpacing: '-0.02em' }}>
              My Trips
            </h1>
          </div>
          <button onClick={handleCreate} className="btn-primary text-sm px-6 py-3 rounded-xl">
            <Plus className="w-4 h-4" />
            Create Trip
          </button>
        </div>

        {/* Filter bar */}
        <div
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 p-4 rounded-2xl"
          style={{ background: 'white', border: '1px solid var(--border-subtle)' }}
        >
          {/* Status tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'var(--ivory-dim)' }}>
            {STATUS_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setStatus(tab)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all"
                style={{
                  background: status === tab ? 'var(--deep-forest)' : 'transparent',
                  color: status === tab ? '#F5F1E8' : 'var(--text-muted)',
                }}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--text-muted)' }} />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search trips…"
              className="w-full pl-9 pr-4 py-2 rounded-xl text-sm outline-none"
              style={{
                background: 'var(--ivory-dim)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--dark-charcoal)',
              }}
            />
          </div>
        </div>

        {/* Grid */}
        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((trip) => (
              <TripCard key={trip.id} trip={trip} currency={user?.currency} />
            ))}
          </div>
        ) : (
          <div
            className="rounded-3xl p-16 text-center border-2 border-dashed"
            style={{ borderColor: 'var(--border)' }}
          >
            <p className="font-display text-3xl mb-2" style={{ color: 'var(--deep-forest)' }}>
              {query ? `No trips matching "${query}"` : 'No trips yet'}
            </p>
            <p className="text-sm mb-8" style={{ color: 'var(--text-muted)' }}>
              Build your first multi-city itinerary.
            </p>
            <button onClick={handleCreate} className="btn-primary text-sm px-8 py-3 rounded-xl">
              <Plus className="w-4 h-4" /> Create Your First Trip
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

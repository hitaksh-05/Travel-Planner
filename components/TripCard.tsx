'use client';

import React from 'react';
import Link from 'next/link';
import { Trip, CurrencyCode } from '@/types';
import {
  calculateTripTotalCost,
  formatCurrency,
  useGlobeTrotterStore,
  SEED_CITIES,
} from '@/lib/store';
import { Trash2, Copy, ArrowRight, Calendar, MapPin } from 'lucide-react';

interface TripCardProps {
  trip: Trip;
  currency?: CurrencyCode;
}

export function TripCard({ trip, currency = 'INR' }: TripCardProps) {
  const { deleteTrip, duplicateTrip } = useGlobeTrotterStore();
  const totalCost = calculateTripTotalCost(trip);
  const isOverBudget = totalCost > trip.budget;

  const cityNames = trip.stops
    .slice(0, 4)
    .map((s) => SEED_CITIES.find((c) => c.id === s.cityId)?.name || s.cityId)
    .filter(Boolean);
  const primaryCity = SEED_CITIES.find((city) => city.id === trip.stops[0]?.cityId);
  const coverImage = primaryCity?.image || trip.coverImage;
  const displayName = trip.name === 'Mediterranean Odyssey' && cityNames.length > 0
    ? cityNames.join(' · ')
    : trip.name;

  return (
    <div
      className="group relative rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl flex flex-col"
      style={{ border: '1px solid var(--border-subtle)', background: 'white' }}
    >
      {/* Cover image */}
      <div className="relative h-52 overflow-hidden">
        <img
          src={coverImage}
          alt={displayName}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.92) 30%, rgba(16,38,31,0.1) 100%)' }} />

        {/* Status badge */}
        <div className="absolute top-3 left-3">
          <span
            className="px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur-md"
            style={{
              background:
                trip.status === 'ongoing' ? 'rgba(184,107,75,0.9)'
                : trip.status === 'completed' ? 'rgba(28,61,46,0.9)'
                : 'rgba(16,38,31,0.75)',
              color: '#F5F1E8',
              border: '1px solid rgba(245,241,232,0.15)',
            }}
          >
            {trip.status}
          </span>
        </div>

        {/* Trip name overlay */}
        <div className="absolute bottom-4 left-4 right-4">
          <h3 className="font-display text-2xl font-bold leading-tight line-clamp-1" style={{ color: '#F5F1E8' }}>
            {displayName}
          </h3>
          <div className="flex items-center gap-1.5 mt-1 text-xs" style={{ color: '#D8C8AA' }}>
            <Calendar className="w-3.5 h-3.5" />
            <span>{trip.startDate} → {trip.endDate}</span>
          </div>
        </div>
      </div>

      {/* Card body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        {/* Cities */}
        <div>
          {cityNames.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {cityNames.map((name, i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 rounded-full text-xs font-medium"
                  style={{ background: 'var(--sand-light)', color: 'var(--text-secondary)' }}
                >
                  {name}
                </span>
              ))}
              {trip.stops.length > 4 && (
                <span className="px-2.5 py-1 rounded-full text-xs" style={{ color: 'var(--text-muted)' }}>
                  +{trip.stops.length - 4} more
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>No cities added yet</p>
          )}
        </div>

        {/* Budget bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Budget usage</span>
            <span
              className="font-semibold"
              style={{ color: isOverBudget ? '#B86B4B' : 'var(--deep-forest)' }}
            >
              {formatCurrency(totalCost, currency)} / {formatCurrency(trip.budget, currency)}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--sand-light)' }}>
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${Math.min(100, (totalCost / Math.max(trip.budget, 1)) * 100)}%`,
                background: isOverBudget ? '#B86B4B' : 'var(--deep-forest)',
              }}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => duplicateTrip(trip.id)}
              title="Duplicate"
              className="p-2 rounded-lg transition-colors"
              style={{ color: 'var(--text-muted)' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--deep-forest)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                if (confirm(`Delete "${trip.name}"?`)) deleteTrip(trip.id);
              }}
              title="Delete"
              className="p-2 rounded-lg transition-colors"
              style={{ color: 'var(--text-muted)' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#B86B4B')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          <Link
            href={`/trips/${trip.id}`}
            className="flex items-center gap-1.5 text-sm font-semibold transition-all px-4 py-2 rounded-xl"
            style={{ background: 'var(--deep-forest)', color: '#F5F1E8' }}
          >
            View / Edit <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

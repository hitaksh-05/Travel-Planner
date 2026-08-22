'use client';

import React from 'react';
import Link from 'next/link';
import { City, CurrencyCode } from '@/types';
import { formatCurrency, useGlobeTrotterStore } from '@/lib/store';
import { ArrowRight, Bookmark, BookmarkCheck } from 'lucide-react';

interface DestinationCardProps {
  city: City;
  currency?: CurrencyCode;
  onSelect?: () => void;
}

export function DestinationCard({ city, currency = 'INR', onSelect }: DestinationCardProps) {
  const { savedDestinations, toggleSaveDestination } = useGlobeTrotterStore();
  const isSaved = savedDestinations.some((s) => s.cityId === city.id);

  return (
    <div
      className="group relative rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
      style={{ border: '1px solid var(--border-subtle)', background: 'white' }}
    >
      {/* Image */}
      <div className="relative h-56 overflow-hidden">
        <img
          src={city.image}
          alt={city.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-107"
        />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.88) 20%, transparent 70%)' }} />

        {/* Save button */}
        <button
          onClick={() => toggleSaveDestination(city.id)}
          className="absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-all"
          style={{
            background: 'rgba(16,38,31,0.65)',
            border: '1px solid rgba(245,241,232,0.15)',
          }}
          title={isSaved ? 'Remove from saved' : 'Save destination'}
        >
          {isSaved
            ? <BookmarkCheck className="w-4 h-4" style={{ color: '#D8C8AA' }} />
            : <Bookmark className="w-4 h-4" style={{ color: 'rgba(245,241,232,0.6)' }} />
          }
        </button>

        {/* Cost badge */}
        <div
          className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur-md"
          style={{
            background: 'rgba(16,38,31,0.7)',
            color: '#D8C8AA',
            border: '1px solid rgba(216,200,170,0.15)',
          }}
        >
          {city.costIndex}
        </div>

        {/* City name overlay */}
        <div className="absolute bottom-4 left-4">
          <h3 className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>{city.name}</h3>
          <p className="text-xs font-medium" style={{ color: '#B86B4B' }}>{city.country}</p>
        </div>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        <p className="text-sm leading-relaxed line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
          {city.description}
        </p>

        <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Avg. daily cost</p>
            <p className="font-semibold text-sm" style={{ color: 'var(--deep-forest)' }}>
              {formatCurrency(city.dailyAvgCost, currency)}/day
            </p>
          </div>
          <button
            onClick={onSelect}
            className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl transition-all"
            style={{ background: 'var(--deep-forest)', color: '#F5F1E8' }}
          >
            Add to Trip <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

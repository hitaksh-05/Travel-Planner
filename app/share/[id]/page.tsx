'use client';

import React, { useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { apiFetch } from '@/lib/apiClient';
import { formatCurrency, SEED_ACTIVITIES, getTripDaysCount } from '@/lib/store';
import { Trip } from '@/types';
import { Compass, MapPin, Calendar, Copy, Share2, Check, Lock, ArrowLeft } from 'lucide-react';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function PublicSharePage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [cloned, setCloned] = useState(false);

  React.useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch<{ success: boolean; trip: any }>(`/api/share/${id}`);
        if (data?.trip) {
          setTrip({
            id: data.trip._id || data.trip.id,
            name: data.trip.name,
            description: data.trip.description,
            coverImage: data.trip.coverImage,
            startDate: data.trip.startDate,
            endDate: data.trip.endDate,
            budget: data.trip.budget,
            status: data.trip.status,
            stops: data.trip.stops || [],
            activities: data.trip.activities || [],
            customExpenses: data.trip.customExpenses || [],
            createdAt: data.trip.createdAt,
            updatedAt: data.trip.updatedAt,
          });
        }
      } catch (err: any) {
        setError(err.message || 'Trip not found');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleClone = async () => {
    if (!isAuthenticated) { router.push(`/login?redirect=/share/${id}`); return; }
    setCloning(true);
    try {
      const data = await apiFetch<{ success: boolean; trip: any }>(`/api/trips/${id}/copy`, { method: 'POST' });
      setCloned(true);
      if (data?.trip) setTimeout(() => router.push(`/trips/${data.trip._id || data.trip.id}`), 900);
    } catch (err: any) {
      alert(err.message || 'Failed to copy trip.');
    } finally {
      setCloning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--warm-ivory)' }}>
        <div className="text-center space-y-4">
          <Compass className="w-10 h-10 animate-spin mx-auto" style={{ color: 'var(--deep-forest)', opacity: 0.5 }} />
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading itinerary…</p>
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: 'var(--warm-ivory)' }}>
        <div className="text-center space-y-6 max-w-sm">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto" style={{ background: 'var(--ivory-dim)', border: '2px solid var(--border)' }}>
            <Lock className="w-8 h-8" style={{ color: 'var(--text-muted)' }} />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>Private itinerary</h1>
            <p className="text-sm mt-2" style={{ color: 'var(--text-muted)' }}>This trip is private or has been removed.</p>
          </div>
          <Link href="/" className="btn-primary text-sm px-6 py-3 rounded-xl inline-flex">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const daysCount = getTripDaysCount(trip);
  const cityCount = trip.stops.length;

  return (
    <div className="min-h-screen" style={{ background: 'var(--warm-ivory)' }}>
      {/* Hero */}
      <div className="relative h-[65vh] min-h-[420px] overflow-hidden">
        <img src={trip.coverImage} alt={trip.name} className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(16,38,31,0.5), rgba(16,38,31,0.92))' }} />

        {/* Back */}
        <div className="absolute top-6 left-6">
          <Link href="/" className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-xl backdrop-blur-md" style={{ background: 'rgba(16,38,31,0.6)', color: '#D8C8AA', border: '1px solid rgba(216,200,170,0.2)' }}>
            <ArrowLeft className="w-3.5 h-3.5" /> GlobeTrotter
          </Link>
        </div>

        {/* CTA buttons top-right */}
        <div className="absolute top-6 right-6 flex gap-2">
          <button onClick={handleCopyLink} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold backdrop-blur-md transition-all" style={{ background: 'rgba(16,38,31,0.65)', color: '#D8C8AA', border: '1px solid rgba(216,200,170,0.2)' }}>
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedLink ? 'Copied!' : 'Share'}
          </button>
          <button onClick={handleClone} disabled={cloning} className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold transition-all" style={{ background: 'var(--terracotta)', color: '#F5F1E8' }}>
            {cloned ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {cloned ? 'Cloned!' : cloning ? 'Cloning…' : 'Copy Trip'}
          </button>
        </div>

        {/* Trip info bottom */}
        <div className="absolute bottom-0 left-0 right-0 px-6 sm:px-12 pb-10 pt-6">
          <div className="max-w-5xl mx-auto">
            <p className="text-xs tracking-widest uppercase mb-3" style={{ color: 'rgba(216,200,170,0.55)' }}>Public Itinerary</p>
            <h1 className="font-display text-5xl sm:text-7xl font-bold leading-none mb-4" style={{ color: '#F5F1E8', letterSpacing: '-0.03em' }}>
              {trip.name}
            </h1>
            <div className="flex flex-wrap items-center gap-6 text-sm" style={{ color: 'rgba(216,200,170,0.65)' }}>
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />{trip.startDate} — {trip.endDate} · {daysCount} days</span>
              <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4" />{cityCount} cities</span>
              <span>{trip.activities.length} activities</span>
              <span>{formatCurrency(trip.budget, user?.currency)} budget</span>
            </div>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="max-w-5xl mx-auto px-6 sm:px-8 py-16 space-y-16">
        {/* Route chain */}
        <div>
          <h2 className="font-display text-3xl font-bold mb-8" style={{ color: 'var(--deep-forest)' }}>The Route</h2>
          <div className="flex flex-wrap items-center gap-2">
            {trip.stops.map((stop, i) => (
              <React.Fragment key={stop.id}>
                <div className="px-4 py-2 rounded-xl text-sm font-semibold" style={{ background: 'white', border: '1px solid var(--border-subtle)', color: 'var(--deep-forest)' }}>
                  {stop.cityId}
                </div>
                {i < trip.stops.length - 1 && (
                  <span className="text-sm" style={{ color: 'var(--terracotta)' }}>→</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Day-by-day */}
        <div>
          <h2 className="font-display text-3xl font-bold mb-8" style={{ color: 'var(--deep-forest)' }}>Day by Day</h2>
          <div className="space-y-4">
            {Array.from({ length: Math.max(daysCount, 1) }).map((_, i) => {
              const dayIndex = i + 1;
              const dayActs = trip.activities.filter(a => a.dayIndex === dayIndex);
              return (
                <div key={dayIndex} className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border-subtle)', background: 'white' }}>
                  <div className="px-6 py-4 border-b flex items-center gap-3" style={{ borderColor: 'var(--border-subtle)', background: 'var(--ivory-dim)' }}>
                    <span className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold" style={{ background: 'var(--deep-forest)', color: '#F5F1E8' }}>
                      {dayIndex}
                    </span>
                    <h3 className="font-semibold text-sm" style={{ color: 'var(--deep-forest)' }}>Day {dayIndex}</h3>
                  </div>
                  <div className="p-6">
                    {dayActs.length > 0 ? (
                      <div className="space-y-3">
                        {dayActs.map(a => {
                          const seed = SEED_ACTIVITIES.find(s => s.id === a.activityId);
                          return (
                            <div key={a.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'var(--ivory-dim)' }}>
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-mono font-semibold w-12 text-right" style={{ color: 'var(--terracotta)' }}>{a.timeSlot}</span>
                                <div>
                                  <p className="text-sm font-semibold" style={{ color: 'var(--dark-charcoal)' }}>{seed?.name || a.customName || 'Activity'}</p>
                                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{a.category} · {a.durationMinutes} min</p>
                                </div>
                              </div>
                              <span className="text-sm font-semibold" style={{ color: 'var(--deep-forest)' }}>{formatCurrency(a.cost, user?.currency)}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm italic" style={{ color: 'var(--text-muted)' }}>No activities scheduled for this day.</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA banner */}
        <div className="rounded-3xl p-10 text-center space-y-5" style={{ background: 'var(--deep-forest)' }}>
          <h3 className="font-display text-4xl font-bold" style={{ color: '#F5F1E8' }}>Inspired by this trip?</h3>
          <p className="text-sm" style={{ color: 'rgba(216,200,170,0.65)' }}>Clone it to your workspace and make it your own.</p>
          <button onClick={handleClone} disabled={cloning} className="btn-primary text-base px-8 py-3.5 rounded-xl inline-flex">
            {cloned ? '✓ Cloned to Your Account' : <><Copy className="w-4 h-4" /> Copy This Trip</>}
          </button>
        </div>
      </div>
    </div>
  );
}

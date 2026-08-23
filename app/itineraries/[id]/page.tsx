'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Check, Clock, MapPin, WalletCards } from 'lucide-react';
import { useAuth } from '@/lib/context/AuthContext';
import { apiFetch } from '@/lib/apiClient';
import { formatCurrency } from '@/lib/store';
import { ReadyMadeItinerary } from '@/types/itinerary';

interface PageProps { params: Promise<{ id: string }>; }

export default function ItineraryDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const { isAuthenticated, user, updateUser } = useAuth();
  const [item, setItem] = useState<ReadyMadeItinerary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [using, setUsing] = useState(false);
  const [used, setUsed] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<{ itinerary: ReadyMadeItinerary }>(`/api/itineraries/${id}`)
      .then((data) => setItem(data.itinerary))
      .catch(() => setError('Unable to load this itinerary. Please try again.'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(Boolean(user?.savedItineraries?.includes(id)));
  }, [id, user?.savedItineraries]);

  const toggleSaved = async () => {
    if (!isAuthenticated) { router.push(`/login?redirect=/itineraries/${id}`); return; }
    const next = !saved;
    setSaved(next);
    const current = user?.savedItineraries || [];
    const nextSaved = next ? [...new Set([...current, id])] : current.filter((item) => item !== id);
    try {
      await apiFetch(`/api/itineraries/${id}/save?saved=${next}`, { method: 'POST' });
      await updateUser({ savedItineraries: nextSaved });
    } catch { setSaved(!next); }
  };

  const useItinerary = async () => {
    if (!isAuthenticated) { router.push(`/login?redirect=/itineraries/${id}`); return; }
    setUsing(true);
    try {
      const data = await apiFetch<{ trip: { id?: string; _id?: string } }>(`/api/itineraries/${id}/use`, { method: 'POST' });
      setUsed(true);
      router.push(`/trips/${data.trip.id || data.trip._id}`);
    } catch { setError('Unable to create your trip. Please try again.'); setUsing(false); }
  };

  if (loading) return <div className="min-h-screen p-10" style={{ background: 'var(--warm-ivory)' }}><div className="max-w-5xl mx-auto h-[520px] rounded-2xl skeleton" /></div>;
  if (error || !item) return <div className="min-h-[70vh] flex items-center justify-center" style={{ background: 'var(--warm-ivory)' }}><div className="text-center"><h1 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>{error || 'Itinerary not found'}</h1><Link href="/itineraries" className="btn-primary inline-flex mt-5 px-5 py-2.5 rounded-xl">Back to itineraries</Link></div></div>;

  const breakdown = Object.entries(item.costBreakdown || {});
  return <div className="min-h-screen pb-16" style={{ background: 'var(--warm-ivory)' }}><div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-10"><Link href="/itineraries" className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--terracotta)' }}><ArrowLeft className="w-4 h-4" /> All itineraries</Link><header className="relative min-h-[420px] rounded-3xl overflow-hidden flex items-end"><img src={item.coverImage} alt={item.title} className="absolute inset-0 w-full h-full object-cover" onError={(event) => { event.currentTarget.src = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80'; }} /><div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,.95), rgba(16,38,31,.15))' }} /><div className="relative p-8 sm:p-12 max-w-3xl"><p className="text-sm" style={{ color: '#D8C8AA' }}>{item.country} · {item.region}</p><h1 className="font-display text-4xl sm:text-6xl font-bold mt-2" style={{ color: '#F5F1E8' }}>{item.title}</h1><p className="mt-4 text-sm sm:text-base" style={{ color: 'rgba(245,241,232,.8)' }}>{item.description}</p><div className="flex flex-wrap gap-4 mt-6 text-xs font-semibold" style={{ color: '#F5F1E8' }}><span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {item.durationDays} days · {item.durationNights} nights</span><span className="flex items-center gap-1.5"><WalletCards className="w-4 h-4" /> {formatCurrency(item.estimatedBudget)} estimated</span><span>{item.travelStyles.join(' · ')}</span></div></div></header><div className="grid lg:grid-cols-[1fr_320px] gap-8"><main className="space-y-6"><section className="rounded-2xl p-6" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Your route</h2><p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>{item.cities.join(' → ')}</p><div className="mt-8 space-y-0">{item.days.map((day, index) => <div key={`${day.dayNumber}-${day.city}`} className="relative pl-10 pb-8 last:pb-0"><div className="absolute left-0 top-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: 'var(--terracotta)', color: 'white' }}>{day.dayNumber}</div>{index < item.days.length - 1 && <div className="absolute left-3.5 top-7 bottom-0 w-px" style={{ background: 'var(--soft-sand)' }} />}<p className="text-xs uppercase tracking-wider" style={{ color: 'var(--terracotta)' }}>Day {day.dayNumber} · {day.city}</p><h3 className="font-display text-xl font-bold mt-1" style={{ color: 'var(--deep-forest)' }}>{day.title}</h3><p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>{day.description}</p><div className="mt-3 grid sm:grid-cols-2 gap-2">{day.activities.map((activity) => <div key={activity} className="flex items-start gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}><Check className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--terracotta)' }} />{activity}</div>)}</div><div className="flex flex-wrap gap-3 mt-3 text-xs" style={{ color: 'var(--text-muted)' }}><span>Day estimate {formatCurrency(day.estimatedCost)}</span><span>Food {formatCurrency(day.food)}</span><span>Transport {formatCurrency(day.transport)}</span></div>{day.notes && <p className="mt-2 text-xs italic" style={{ color: 'var(--text-muted)' }}>{day.notes}</p>}</div>)}</div></section></main><aside className="space-y-5"><section className="rounded-2xl p-6 sticky top-24" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Make it yours</h2><p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>Create an editable copy in My Trips. Your changes will never affect this curated route.</p><div className="flex gap-2 mt-5"><button onClick={useItinerary} disabled={using || used} className="btn-primary flex-1 justify-center py-3 rounded-xl">{used ? 'Trip created' : using ? 'Creating your trip...' : 'Use this itinerary'} <ArrowRight className="w-4 h-4" /></button><button onClick={toggleSaved} className="p-3 rounded-xl" title={saved ? 'Remove from saved' : 'Save itinerary'} style={{ background: 'var(--ivory-dim)', color: 'var(--deep-forest)' }}>{saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}</button></div><div className="mt-6 pt-5 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}><p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Estimated cost breakdown</p>{breakdown.map(([key, value]) => <div key={key} className="flex justify-between text-sm"><span className="capitalize" style={{ color: 'var(--text-secondary)' }}>{key.replace(/([A-Z])/g, ' $1')}</span><span className="font-semibold" style={{ color: 'var(--deep-forest)' }}>{formatCurrency(Number(value))}</span></div>)}<div className="flex justify-between pt-3 border-t font-bold" style={{ borderColor: 'var(--border-subtle)', color: 'var(--deep-forest)' }}><span>Estimated total</span><span>{formatCurrency(item.estimatedBudget)}</span></div><p className="text-xs" style={{ color: 'var(--text-muted)' }}>Planning estimates, not booking prices.</p></div></section><section className="rounded-2xl p-5" style={{ background: 'var(--deep-forest)', color: 'var(--warm-ivory)' }}><MapPin className="w-5 h-5 mb-3" style={{ color: 'var(--terracotta-light)' }} /><p className="text-xs uppercase tracking-wider" style={{ color: '#D8C8AA' }}>Best time</p><p className="font-semibold mt-1">{item.bestTime}</p><p className="text-xs mt-4" style={{ color: 'rgba(245,241,232,.65)' }}>Ideal for {item.travelStyles.join(', ').toLowerCase()} travellers.</p></section></aside></div></div></div>;
}

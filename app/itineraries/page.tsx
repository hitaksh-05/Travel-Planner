'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, BookmarkCheck, CalendarDays, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/lib/context/AuthContext';
import { apiFetch } from '@/lib/apiClient';
import { formatCurrency } from '@/lib/store';
import { ReadyMadeItinerary } from '@/types/itinerary';

const regions = ['All', 'India', 'Asia', 'Europe', 'Middle East', 'Americas', 'Africa', 'Oceania'];
const styles = ['All', 'Adventure', 'Beach', 'Culture', 'Food', 'Luxury', 'Budget', 'Family', 'Romantic', 'Backpacking', 'Nature'];
const durations = [['All', 'All'], ['3-5 days', '3-5'], ['6-8 days', '6-8'], ['9-14 days', '9-14'], ['14+ days', '14+']];
const budgets = ['All', 'Budget', 'Moderate', 'Premium'];

export default function ItinerariesPage() {
  const { user, isAuthenticated, updateUser } = useAuth();
  const [items, setItems] = useState<ReadyMadeItinerary[]>([]);
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('All');
  const [style, setStyle] = useState('All');
  const [duration, setDuration] = useState('All');
  const [budget, setBudget] = useState('All');
  const [sort, setSort] = useState('Recommended');
  const [saved, setSaved] = useState<string[]>(user?.savedItineraries || []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true); setError('');
      const params = new URLSearchParams({ q: query, region, style, duration, budget });
      apiFetch<{ itineraries: ReadyMadeItinerary[] }>(`/api/itineraries?${params}`)
        .then((data) => setItems(data.itineraries || []))
        .catch(() => setError('Unable to load itineraries. Please try again.'))
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [budget, duration, query, region, style]);

  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(user?.savedItineraries || []);
  }, [user?.savedItineraries]);

  const sortedItems = useMemo(() => [...items].sort((a, b) => sort === 'Shortest' ? a.durationDays - b.durationDays : sort === 'Longest' ? b.durationDays - a.durationDays : sort === 'Lowest budget' ? a.estimatedBudget - b.estimatedBudget : sort === 'Highest budget' ? b.estimatedBudget - a.estimatedBudget : Number(b.featured) - Number(a.featured)), [items, sort]);

  const toggleSaved = async (id: string) => {
    if (!isAuthenticated) return;
    const shouldSave = !saved.includes(id);
    setSaved((current) => shouldSave ? [...current, id] : current.filter((item) => item !== id));
    try {
      await apiFetch(`/api/itineraries/${id}/save?saved=${shouldSave}`, { method: 'POST' });
      await updateUser({ savedItineraries: shouldSave ? [...saved, id] : saved.filter((item) => item !== id) });
    }
    catch { setSaved((current) => shouldSave ? current.filter((item) => item !== id) : [...current, id]); }
  };

  return <div className="min-h-screen py-12" style={{ background: 'var(--warm-ivory)' }}><div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
    <header className="max-w-3xl"><p className="text-xs uppercase tracking-[0.18em] mb-2" style={{ color: 'var(--terracotta)' }}>Curated journeys</p><h1 className="font-display text-5xl sm:text-6xl font-bold" style={{ color: 'var(--deep-forest)' }}>Ready-made itineraries</h1><p className="mt-4 text-lg" style={{ color: 'var(--text-secondary)' }}>Skip the planning. Pick a trip, make it yours.</p></header>
    <section className="rounded-2xl p-4 sm:p-5 space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><div className="relative"><Search className="absolute left-4 top-3.5 w-4 h-4" style={{ color: 'var(--text-muted)' }} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Japan, beach, culture, 7 days..." className="w-full rounded-xl py-3 pl-11 pr-4" style={{ border: '1px solid var(--border-subtle)', outline: 'none' }} /></div><div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}><SlidersHorizontal className="w-4 h-4" /> Refine your journey</div><div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3">{[[['Region', regions, region, setRegion], ['Travel style', styles, style, setStyle], ['Duration', durations.map(([label]) => label), durations.find(([, value]) => value === duration)?.[0] || 'All', (value: string) => setDuration(durations.find(([label]) => label === value)?.[1] || 'All')], ['Budget', budgets, budget, setBudget], ['Sort', ['Recommended', 'Shortest', 'Longest', 'Lowest budget', 'Highest budget'], sort, setSort]] as const].flat().map(([label, options, value, setter]) => <label key={label} className="text-xs" style={{ color: 'var(--text-muted)' }}>{label}<select value={value} onChange={(event) => setter(event.target.value)} className="mt-1 w-full rounded-lg px-3 py-2.5" style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', background: 'var(--warm-ivory)' }}>{options.map((option) => <option key={String(option)}>{option}</option>)}</select></label>)}</div></section>
    {error && <div className="rounded-xl p-4 text-sm" style={{ background: '#fff4ef', color: 'var(--terracotta)' }}>{error}</div>}
    <div className="flex items-center justify-between"><p className="text-sm" style={{ color: 'var(--text-muted)' }}>{loading ? 'Finding curated journeys...' : `${sortedItems.length} itineraries`}</p><Link href="/profile?tab=saved" className="text-sm font-semibold" style={{ color: 'var(--terracotta)' }}>Saved journeys <ArrowRight className="inline w-4 h-4" /></Link></div>
    {loading ? <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">{[1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="h-[430px] rounded-2xl skeleton" />)}</div> : sortedItems.length === 0 ? <div className="rounded-2xl p-12 text-center" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>No itineraries match your filters.</h2><p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>Try a broader region, style, or duration.</p></div> : <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">{sortedItems.map((item) => <article key={item.id || item.slug} className="overflow-hidden rounded-2xl" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><div className="relative h-56"><img src={item.coverImage} alt={item.title} className="w-full h-full object-cover" onError={(event) => { event.currentTarget.src = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80'; }} /><div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,.9), transparent 70%)' }} /><button onClick={() => toggleSaved(item.slug || item.id)} title={saved.includes(item.slug || item.id) ? 'Remove from saved' : 'Save itinerary'} className="absolute top-3 right-3 p-2 rounded-full" style={{ background: 'rgba(16,38,31,.8)', color: '#F5F1E8' }}>{saved.includes(item.slug || item.id) ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}</button><div className="absolute bottom-4 left-4 right-4"><p className="text-xs" style={{ color: '#D8C8AA' }}>{item.country} · {item.region}</p><h2 className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>{item.title}</h2></div></div><div className="p-5 space-y-4"><div className="flex flex-wrap gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}><span>{item.durationDays} days · {item.durationNights} nights</span><span>·</span><span>{item.travelStyles.slice(0, 2).join(' · ')}</span></div><p className="text-sm line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{item.description}</p><p className="text-sm font-semibold" style={{ color: 'var(--deep-forest)' }}>{formatCurrency(item.estimatedBudget, user?.currency || 'INR')} estimated</p><p className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.cities.join(' → ')} · {item.days.reduce((count, day) => count + day.activities.length, 0)} activities · {item.bestTime}</p><div className="flex gap-2"><Link href={`/itineraries/${item.slug || item.id}`} className="flex-1 text-center text-xs font-semibold px-3 py-2.5 rounded-xl" style={{ background: 'var(--ivory-dim)', color: 'var(--deep-forest)' }}>View itinerary</Link><Link href={`/itineraries/${item.slug || item.id}`} className="btn-primary flex-1 justify-center text-xs px-3 py-2.5 rounded-xl"><CalendarDays className="w-3.5 h-3.5" /> Use this trip</Link></div></div></article>)}</div>}
  </div></div>;
}

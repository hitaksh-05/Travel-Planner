'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/context/AuthContext';
import { apiFetch } from '@/lib/apiClient';
import { ReadyMadeItinerary } from '@/types/itinerary';
import { ArrowRight, BarChart3, Database, MapPin, RefreshCw, Shield, Users, WalletCards } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface AdminOverview {
  kpis: { totalUsers: number; totalTrips: number; upcomingTrips: number; completedTrips: number; totalBudget: number; savedDestinations: number; mostPopularDestination: string };
  users: { _id: string; name: string; email: string; role: string; createdAt: string; savedDestinations?: unknown[] }[];
  trips: { _id: string; name: string; budget: number; status: string; startDate: string; endDate: string }[];
  database: string;
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export default function AdminPage() {
  const { user, loading } = useAuth();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [itineraries, setItineraries] = useState<ReadyMadeItinerary[]>([]);

  const loadOverview = async () => {
    setRefreshing(true); setError('');
    try {
      setOverview(await apiFetch<AdminOverview>('/api/admin/overview'));
      const itineraryData = await apiFetch<{ itineraries: ReadyMadeItinerary[] }>('/api/admin/itineraries');
      setItineraries(itineraryData.itineraries || []);
    }
    catch { setError('Unable to load admin data. Check database connectivity and permissions.'); }
    finally { setRefreshing(false); }
  };

  useEffect(() => { if (user?.role === 'admin') { // eslint-disable-next-line react-hooks/set-state-in-effect
      loadOverview();
    } }, [user?.role]);

  if (loading) return <div className="min-h-screen" style={{ background: 'var(--warm-ivory)' }} />;
  if (!user || user.role !== 'admin') return <div className="min-h-[70vh] flex items-center justify-center px-6" style={{ background: 'var(--warm-ivory)' }}><div className="text-center"><Shield className="mx-auto w-10 h-10 mb-4" style={{ color: 'var(--terracotta)' }} /><h1 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>Admin access required</h1><p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>This area is restricted to authorized administrators.</p><Link href="/dashboard" className="btn-primary inline-flex mt-6 px-5 py-2.5 rounded-xl text-sm">Return to dashboard</Link></div></div>;

  const cards: { label: string; value: string | number; Icon: LucideIcon }[] = overview ? [
    { label: 'Total users', value: overview.kpis.totalUsers, Icon: Users }, { label: 'Total trips', value: overview.kpis.totalTrips, Icon: BarChart3 }, { label: 'Upcoming trips', value: overview.kpis.upcomingTrips, Icon: MapPin }, { label: 'Completed trips', value: overview.kpis.completedTrips, Icon: Shield }, { label: 'Saved destinations', value: overview.kpis.savedDestinations, Icon: MapPin }, { label: 'Planned budget', value: money.format(overview.kpis.totalBudget), Icon: WalletCards },
  ] : [];

  return <div className="min-h-screen py-12" style={{ background: 'var(--warm-ivory)' }}><div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-[0.18em] mb-2" style={{ color: 'var(--terracotta)' }}>Control room</p><h1 className="font-display text-5xl font-bold" style={{ color: 'var(--deep-forest)' }}>Admin dashboard</h1><p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>Operational data from the GlobeTrotter database.</p></div><button onClick={loadOverview} disabled={refreshing} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background: 'white', border: '1px solid var(--border-subtle)', color: 'var(--deep-forest)' }}><RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh analytics</button></div>
    {error && <div className="rounded-xl p-4 text-sm" style={{ background: '#fff4ef', color: 'var(--terracotta)', border: '1px solid #edc4b3' }}>{error}</div>}
    {overview && <>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">{cards.map(({ label, value, Icon }) => <div key={label} className="rounded-2xl p-5" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><Icon className="w-5 h-5 mb-4" style={{ color: 'var(--terracotta)' }} /><p className="text-xs" style={{ color: 'var(--text-muted)' }}>{label}</p><p className="font-display text-2xl font-bold mt-1" style={{ color: 'var(--deep-forest)' }}>{value}</p></div>)}</div>
      <div className="grid lg:grid-cols-3 gap-6"><section className="lg:col-span-2 rounded-2xl p-6" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><div className="flex justify-between items-center mb-5"><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Recent trips</h2><Link href="/trips" className="text-sm font-semibold" style={{ color: 'var(--terracotta)' }}>Open trips <ArrowRight className="inline w-4 h-4" /></Link></div><div className="space-y-3">{overview.trips.slice(0, 8).map((trip) => <div key={trip._id} className="flex items-center justify-between gap-4 py-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}><div><p className="font-semibold text-sm" style={{ color: 'var(--deep-forest)' }}>{trip.name}</p><p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{trip.startDate} to {trip.endDate} · {trip.status}</p></div><span className="text-sm font-semibold">{money.format(trip.budget || 0)}</span></div>)}{overview.trips.length === 0 && <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No trips in the database.</p>}</div></section><section className="rounded-2xl p-6" style={{ background: 'var(--deep-forest)', color: 'var(--warm-ivory)' }}><Database className="w-6 h-6 mb-5" style={{ color: 'var(--terracotta-light)' }} /><h2 className="font-display text-2xl font-bold">System health</h2><div className="mt-6 space-y-4 text-sm"><p className="flex justify-between"><span style={{ color: 'rgba(245,241,232,0.65)' }}>Database</span><strong>{overview.database}</strong></p><p className="flex justify-between"><span style={{ color: 'rgba(245,241,232,0.65)' }}>API</span><strong>online</strong></p><p className="flex justify-between"><span style={{ color: 'rgba(245,241,232,0.65)' }}>Popular destination</span><strong>{overview.kpis.mostPopularDestination}</strong></p></div></section></div>
      <section className="rounded-2xl p-6" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><div className="flex justify-between items-center mb-5"><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Users</h2><span className="text-xs" style={{ color: 'var(--text-muted)' }}>Latest 100</span></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}><th className="py-3">Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Saved</th></tr></thead><tbody>{overview.users.map((item) => <tr key={item._id} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}><td className="py-3 font-semibold">{item.name}</td><td>{item.email}</td><td>{item.role}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td><td>{item.savedDestinations?.length || 0}</td></tr>)}</tbody></table></div></section>
      <section className="rounded-2xl p-6" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><div className="flex justify-between items-center mb-5"><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Ready-made itineraries</h2><Link href="/itineraries" className="text-sm font-semibold" style={{ color: 'var(--terracotta)' }}>View library <ArrowRight className="inline w-4 h-4" /></Link></div><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{itineraries.slice(0, 12).map((item) => <div key={item.slug || item.id} className="p-4 rounded-xl" style={{ background: 'var(--ivory-dim)' }}><p className="font-semibold text-sm" style={{ color: 'var(--deep-forest)' }}>{item.title}</p><p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{item.region} · {item.durationDays} days · {item.published ? 'Published' : 'Draft'}</p><div className="flex gap-2 mt-3"><button onClick={async () => { await apiFetch(`/api/admin/itineraries/${item.slug || item.id}`, { method: 'PATCH', body: JSON.stringify({ featured: !item.featured }) }); setItineraries((current) => current.map((entry) => (entry.slug === item.slug ? { ...entry, featured: !entry.featured } : entry))); }} className="text-xs font-semibold" style={{ color: 'var(--terracotta)' }}>{item.featured ? 'Unfeature' : 'Feature'}</button><button onClick={async () => { await apiFetch(`/api/admin/itineraries/${item.slug || item.id}`, { method: 'PATCH', body: JSON.stringify({ published: !item.published }) }); setItineraries((current) => current.map((entry) => (entry.slug === item.slug ? { ...entry, published: !entry.published } : entry))); }} className="text-xs font-semibold" style={{ color: 'var(--deep-forest)' }}>{item.published ? 'Unpublish' : 'Publish'}</button></div></div>)}</div></section>
    </>}
  </div></div>;
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, BookmarkCheck, CalendarPlus, Search, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore, SEED_ACTIVITIES, SEED_CITIES, formatCurrency } from '@/lib/store';

interface CountryRecord { cca2: string; name: { common: string }; capital?: string[]; region: string; subregion?: string; flags?: { svg?: string; png?: string }; }
interface ExploreDestination { id: string; name: string; country: string; region: string; image: string; description: string; dailyAvgCost: number; duration: number; activities: string[]; }
interface GeocodeResult { id: number; name: string; country: string; region?: string; }

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1000&q=80';

function placeImage(place: string, lock: string): string {
  const seed = `${place}-${lock}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `https://picsum.photos/seed/globetrotter-${seed}/1000/600`;
}

function destinationFromCountry(country: CountryRecord): ExploreDestination {
  const capital = country.capital?.[0] || country.name.common;
  const activities = country.region === 'Asia'
    ? ['Street food tour', 'Temple and heritage visits', 'Local market walk']
    : country.region === 'Europe'
      ? ['Historic landmark tour', 'Museum and gallery visit', 'Local food experience']
      : country.region === 'Africa'
        ? ['Wildlife and nature tour', 'Cultural heritage visit', 'Local market walk']
        : ['City highlights tour', 'Food and culture experience', 'Nature and neighborhood walk'];
  return { id: `country-${country.cca2.toLowerCase()}`, name: capital, country: country.name.common, region: country.subregion || country.region, image: placeImage(`${capital},${country.name.common}`, country.cca2), description: `Discover ${capital}, the gateway to ${country.name.common}.`, dailyAvgCost: 4500, duration: 4, activities };
}

export default function ExplorePage() {
  const { user } = useAuth();
  const { savedDestinations, toggleSaveDestination } = useGlobeTrotterStore();
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('All');
  const [countries, setCountries] = useState<CountryRecord[]>([]);
  const [geocoded, setGeocoded] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [selectedCity, setSelectedCity] = useState<string | null>(null);

  useEffect(() => {
    const cached = sessionStorage.getItem('gt-countries-v1');
    if (cached) { // eslint-disable-next-line react-hooks/set-state-in-effect
      setCountries(JSON.parse(cached)); setLoading(false); return; }
    fetch('/api/countries')
      .then((response) => { if (!response.ok) throw new Error('countries'); return response.json(); })
      .then((data: { countries?: CountryRecord[] }) => { const unique = (data.countries || []).filter((country) => country.cca2 && country.name?.common).sort((a, b) => a.name.common.localeCompare(b.name.common)); setCountries(unique); sessionStorage.setItem('gt-countries-v1', JSON.stringify(unique)); })
      .catch(() => { setCountries([]); setError('The world directory is temporarily unavailable. Showing featured destinations instead.'); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) { // eslint-disable-next-line react-hooks/set-state-in-effect
      setGeocoded([]); return; }
    const timer = window.setTimeout(() => {
      setSearching(true);
      fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=12&language=en&format=json`)
        .then((response) => response.ok ? response.json() : { results: [] })
        .then((data: { results?: GeocodeResult[] }) => setGeocoded(data.results || []))
        .catch(() => setGeocoded([]))
        .finally(() => setSearching(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const regions = ['All', ...Array.from(new Set(countries.map((country) => country.subregion || country.region))).sort()];
  const seeded = useMemo(() => SEED_CITIES.map((city): ExploreDestination => ({ id: city.id, name: city.name, country: city.country, region: city.region, image: city.image, description: city.description, dailyAvgCost: Math.round(city.dailyAvgCost / 100) * 100, duration: 4, activities: SEED_ACTIVITIES.filter((activity) => activity.cityId === city.id).slice(0, 3).map((activity) => activity.name) })), []);
  const destinations = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const cityResults: ExploreDestination[] = geocoded.filter((item) => item.name && item.country).map((item) => ({ id: `geo-${item.id}`, name: item.name, country: item.country, region: item.region || 'World', image: placeImage(`${item.name},${item.country}`, String(item.id)), description: `Plan a memorable stay in ${item.name}, ${item.country}.`, dailyAvgCost: 4500, duration: 4, activities: ['City highlights tour', 'Local food experience', 'Cultural landmark visit'] }));
    const countryResults = countries.filter((country) => !normalized || country.name.common.toLowerCase().includes(normalized) || country.capital?.some((capital) => capital.toLowerCase().includes(normalized)) || (country.subregion || country.region).toLowerCase().includes(normalized)).map(destinationFromCountry);
    const merged = normalized ? [...seeded.filter((city) => [city.name, city.country, city.region].some((value) => value.toLowerCase().includes(normalized))), ...cityResults, ...countryResults] : [...seeded, ...countryResults];
    return merged.filter((destination, index, list) => list.findIndex((item) => item.name.toLowerCase() === destination.name.toLowerCase() && item.country.toLowerCase() === destination.country.toLowerCase()) === index).filter((destination) => region === 'All' || destination.region === region).slice(0, 60);
  }, [countries, geocoded, query, region, seeded]);

  return <div className="min-h-screen py-12" style={{ background: 'var(--warm-ivory)' }}><div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6"><div><p className="text-xs uppercase tracking-[0.18em] mb-2" style={{ color: 'var(--terracotta)' }}>The world, catalogued</p><h1 className="font-display text-5xl font-bold" style={{ color: 'var(--deep-forest)' }}>Explore destinations</h1><p className="mt-3 max-w-xl" style={{ color: 'var(--text-secondary)' }}>Search countries and cities worldwide, save the places that call to you, and start planning.</p></div><Link href="/trips/new" className="btn-primary text-sm px-5 py-3 rounded-xl"><CalendarPlus className="w-4 h-4" /> Plan a trip <ArrowRight className="w-4 h-4" /></Link></div>
    <div className="flex flex-col sm:flex-row gap-3"><div className="relative flex-1"><Search className="absolute left-4 top-3.5 w-4 h-4" style={{ color: 'var(--text-muted)' }} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search any city or country, e.g. Ahmedabad or Japan" className="w-full rounded-xl py-3 pl-11 pr-4" style={{ background: 'white', border: '1px solid var(--border-subtle)', outline: 'none' }} />{searching && <span className="absolute right-4 top-3.5 text-xs" style={{ color: 'var(--text-muted)' }}>Searching...</span>}</div><select value={region} onChange={(event) => setRegion(event.target.value)} className="rounded-xl px-4 py-3" style={{ background: 'white', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>{regions.map((option) => <option key={option}>{option}</option>)}</select></div>
    {error && <div className="rounded-xl p-4 text-sm" style={{ background: '#fff4ef', color: 'var(--terracotta)' }}>{error}</div>}
    <div className="flex items-center justify-between"><p className="text-sm" style={{ color: 'var(--text-muted)' }}>{loading ? 'Loading the world directory...' : `${destinations.length} destinations shown`}</p><Link href="/profile?tab=saved" className="text-sm font-semibold" style={{ color: 'var(--terracotta)' }}>View saved <ArrowRight className="inline w-4 h-4" /></Link></div>
    {loading ? <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">{[1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="h-96 rounded-2xl animate-pulse" style={{ background: 'var(--sand-light)' }} />)}</div> : destinations.length === 0 ? <div className="rounded-2xl p-12 text-center" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><h2 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>No matching destinations</h2><p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>Try a different city, country, or region.</p></div> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">{destinations.map((destination) => { const isSaved = savedDestinations.some((saved) => saved.cityId === destination.id); const isOpen = selectedCity === destination.id; return <article key={destination.id} className="rounded-2xl overflow-hidden" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}><div className="relative h-56"><img src={destination.image} alt={destination.name} className="w-full h-full object-cover" onError={(event) => { event.currentTarget.src = FALLBACK_IMAGE; }} /><div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.88), transparent 65%)' }} /><button onClick={() => toggleSaveDestination(destination.id)} className="absolute top-3 right-3 p-2 rounded-full" title={isSaved ? 'Remove from saved' : 'Save destination'} style={{ background: 'rgba(16,38,31,0.75)', color: '#F5F1E8' }}>{isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}</button><div className="absolute bottom-4 left-4"><h2 className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>{destination.name}</h2><p className="text-xs" style={{ color: '#D8C8AA' }}>{destination.country} · {destination.region}</p></div></div><div className="p-5 space-y-4"><p className="text-sm line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{destination.description}</p><div className="grid grid-cols-2 gap-2 text-xs" style={{ color: 'var(--text-muted)' }}><span>From {formatCurrency(destination.dailyAvgCost, user?.currency || 'INR')} / day</span><span>{destination.duration} days recommended</span></div><div className="flex gap-2"><Link href={`/trips/new?city=${encodeURIComponent(destination.id)}`} className="btn-primary flex-1 justify-center text-xs px-3 py-2.5 rounded-xl"><CalendarPlus className="w-3.5 h-3.5" /> Plan trip</Link><button onClick={() => setSelectedCity(isOpen ? null : destination.id)} className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold" style={{ background: 'var(--ivory-dim)', color: 'var(--deep-forest)' }}><Sparkles className="w-3.5 h-3.5" /> Activities</button></div>{isOpen && <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>{destination.activities.map((activity) => <div key={activity} className="text-xs font-semibold" style={{ color: 'var(--deep-forest)' }}>{activity}</div>)}</div>}</div></article>; })}</div>}
  </div></div>;
}

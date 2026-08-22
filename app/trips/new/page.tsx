'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore, SEED_CITIES } from '@/lib/store';
import { COUNTRIES } from '@/lib/countries';
import { ArrowRight } from 'lucide-react';

const COVER_PRESETS = [
  'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=1200&q=80',
];

const inputStyle = {
  background: 'white',
  border: '1px solid var(--border-subtle)',
  color: 'var(--dark-charcoal)',
  borderRadius: '0.75rem',
  padding: '0.75rem 1rem',
  fontSize: '0.875rem',
  width: '100%',
  outline: 'none',
  transition: 'border-color 0.15s',
};

export default function CreateTripPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { createTrip } = useGlobeTrotterStore();

  const [name, setName] = useState('Mediterranean Odyssey');
  const [startDate, setStartDate] = useState('2026-09-15');
  const [endDate, setEndDate] = useState('2026-09-25');
  const [budget, setBudget] = useState<number>(120000);
  const [description, setDescription] = useState(
    'A multi-city journey through history, coastal dining, and iconic sights.'
  );
  const [coverImage, setCoverImage] = useState(COVER_PRESETS[0]);
  const [selectedCities, setSelectedCities] = useState<string[]>(['rome', 'florence']);
  const [countryQuery, setCountryQuery] = useState('');

  const toggleCity = (id: string) =>
    setSelectedCities((prev) => prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]);

  const matchingCountries = COUNTRIES.filter((country) =>
    country.toLowerCase().includes(countryQuery.toLowerCase())
  ).slice(0, 12);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) { router.push('/login?redirect=/trips/new'); return; }

    const stops = selectedCities.map((cityId, idx) => ({
      id: `stop-init-${Date.now()}-${idx}`,
      tripId: '',
      cityId,
      order: idx + 1,
      startDate,
      endDate,
      durationDays: 3,
    }));

    const newTrip = await createTrip({ name, startDate, endDate, budget, description, coverImage, stops, activities: [] });
    router.push(`/trips/${newTrip.id}`);
  };

  const LabelStyle = { display: 'block', fontSize: '0.7rem', fontWeight: '600', letterSpacing: '0.1em', textTransform: 'uppercase' as const, marginBottom: '0.5rem', color: 'var(--text-muted)' };

  return (
    <div className="min-h-screen py-12" style={{ background: 'var(--warm-ivory)' }}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-10">
          <p className="text-sm mb-1" style={{ color: 'var(--text-muted)' }}>Start planning</p>
          <h1 className="font-display text-5xl font-bold" style={{ color: 'var(--deep-forest)', letterSpacing: '-0.02em' }}>
            Create a Trip
          </h1>
        </div>

        {/* Cover preview + form */}
        <div className="rounded-3xl overflow-hidden" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
          {/* Cover image strip */}
          <div className="relative h-52 overflow-hidden">
            <img src={coverImage} alt="Cover" className="w-full h-full object-cover" />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.9), rgba(16,38,31,0.2))' }} />
            <div className="absolute bottom-6 left-8">
              <p className="text-xs tracking-widest uppercase mb-1" style={{ color: 'rgba(216,200,170,0.6)' }}>New Itinerary</p>
              <p className="font-display text-3xl font-bold" style={{ color: '#F5F1E8' }}>{name || 'Untitled Trip'}</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-8">
            {/* Name */}
            <div>
              <label style={LabelStyle}>Trip Title</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Grand Europe Tour"
                style={inputStyle}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--terracotta)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
              />
            </div>

            {/* Dates + budget */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                { label: 'Start Date', value: startDate, setter: setStartDate, type: 'date' },
                { label: 'End Date', value: endDate, setter: setEndDate, type: 'date' },
              ].map(({ label, value, setter, type }) => (
                <div key={label}>
                  <label style={LabelStyle}>{label}</label>
                  <input
                    type={type}
                    required
                    value={value}
                    onChange={e => setter(e.target.value)}
                    style={inputStyle}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--terracotta)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
                  />
                </div>
              ))}
              <div>
                <label style={LabelStyle}>Budget (₹)</label>
                <input
                  type="number"
                  required
                  step={5000}
                  value={budget}
                  onChange={e => setBudget(Number(e.target.value))}
                  style={inputStyle}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--terracotta)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label style={LabelStyle}>Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Add travel notes, inspiration, or companion details…"
                style={{ ...inputStyle, resize: 'vertical' }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--terracotta)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
              />
            </div>

            {/* Cover presets */}
            <div>
              <label style={LabelStyle}>Cover Photography</label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {COVER_PRESETS.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCoverImage(img)}
                    className="h-16 rounded-xl overflow-hidden transition-all relative"
                    style={{
                      outline: coverImage === img ? '2px solid var(--terracotta)' : '2px solid transparent',
                      outlineOffset: '2px',
                      opacity: coverImage === img ? 1 : 0.65,
                    }}
                  >
                    <img src={img} alt={`Preset ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Cities */}
            <div>
              <label style={LabelStyle}>Explore by Country</label>
              <input
                type="search"
                value={countryQuery}
                onChange={(e) => setCountryQuery(e.target.value)}
                placeholder="Search any country worldwide"
                style={inputStyle}
              />
              {countryQuery && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {matchingCountries.map((country) => (
                    <button
                      key={country}
                      type="button"
                      onClick={() => setCountryQuery(country)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium"
                      style={{ background: 'var(--ivory-dim)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                    >
                      {country}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label style={LabelStyle}>Starting Destinations <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({selectedCities.length} selected)</span></label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
                {SEED_CITIES.filter((city) => !countryQuery || city.country.toLowerCase().includes(countryQuery.toLowerCase())).map((city) => {
                  const selected = selectedCities.includes(city.id);
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => toggleCity(city.id)}
                      className="p-3 rounded-xl text-left text-xs font-medium transition-all"
                      style={{
                        background: selected ? 'var(--deep-forest)' : 'var(--ivory-dim)',
                        color: selected ? '#F5F1E8' : 'var(--text-secondary)',
                        border: '1px solid',
                        borderColor: selected ? 'var(--deep-forest)' : 'var(--border-subtle)',
                      }}
                    >
                      <span className="block font-semibold">{city.name}</span>
                      <span style={{ color: selected ? 'rgba(245,241,232,0.6)' : 'var(--text-muted)' }}>{city.country}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => router.back()}
                className="px-5 py-2.5 rounded-xl text-sm font-medium"
                style={{ background: 'var(--ivory-dim)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary text-sm px-8 py-3 rounded-xl">
                Build Trip Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore, SEED_CITIES } from '@/lib/store';
import { CurrencyCode } from '@/types';
import { DestinationCard } from '@/components/DestinationCard';
import { CheckCircle2, RotateCcw, User, Bookmark } from 'lucide-react';

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'white',
  border: '1px solid var(--border-subtle)',
  color: 'var(--dark-charcoal)',
  borderRadius: '0.75rem',
  padding: '0.75rem 1rem',
  fontSize: '0.875rem',
  outline: 'none',
  transition: 'border-color 0.15s',
};

const LabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.7rem',
  fontWeight: '600',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  marginBottom: '0.5rem',
  color: 'var(--text-muted)',
};

function ProfileContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'saved' ? 'saved' : 'profile';

  const { user, updateUser } = useAuth();
  const { savedDestinations, resetDemoData } = useGlobeTrotterStore();

  const [tab, setTab] = useState<'profile' | 'saved'>(initialTab);
  const [name, setName] = useState(user?.name || 'Alex Morgan');
  const [currency, setCurrency] = useState<CurrencyCode>(user?.currency || 'INR');
  const [savedMessage, setSavedMessage] = useState(false);

  const savedCityObjects = SEED_CITIES.filter((c) =>
    savedDestinations.some((s) => s.cityId === c.id)
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUser({ name, currency });
    setSavedMessage(true);
    setTimeout(() => setSavedMessage(false), 2500);
  };

  const TABS = [
    { id: 'profile' as const, label: 'Profile', icon: User },
    { id: 'saved' as const, label: `Saved (${savedCityObjects.length})`, icon: Bookmark },
  ];

  return (
    <div className="min-h-screen py-12" style={{ background: 'var(--warm-ivory)' }}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 justify-between">
          <div className="flex items-center gap-5">
            <img
              src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'}
              alt={user?.name || 'User'}
              className="w-20 h-20 rounded-2xl object-cover"
              style={{ border: '2px solid var(--border)' }}
            />
            <div>
              <h1 className="font-display text-4xl font-bold" style={{ color: 'var(--deep-forest)', letterSpacing: '-0.02em' }}>
                {user?.name || name}
              </h1>
              <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>{user?.email}</p>
            </div>
          </div>

          <button
            onClick={() => { if (confirm('Reset all data to demo state?')) resetDemoData(); }}
            className="flex items-center gap-1.5 text-xs px-4 py-2 rounded-xl font-medium"
            style={{ background: 'var(--ivory-dim)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className="flex items-center gap-1.5 px-5 py-3 text-sm font-medium transition-all relative"
              style={{
                color: tab === id ? 'var(--deep-forest)' : 'var(--text-muted)',
                fontWeight: tab === id ? '600' : '400',
              }}
            >
              <Icon className="w-4 h-4" />
              {label}
              {tab === id && (
                <div
                  className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full"
                  style={{ background: 'var(--terracotta)' }}
                />
              )}
            </button>
          ))}
        </div>

        {/* Profile tab */}
        {tab === 'profile' && (
          <div
            className="rounded-3xl p-8"
            style={{ background: 'white', border: '1px solid var(--border-subtle)' }}
          >
            <h2 className="font-display text-2xl font-bold mb-8" style={{ color: 'var(--deep-forest)' }}>
              Account Settings
            </h2>

            <form onSubmit={handleSaveProfile} className="space-y-6 max-w-lg">
              <div>
                <label style={LabelStyle}>Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={inputStyle}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--terracotta)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
                />
              </div>

              <div>
                <label style={LabelStyle}>Email</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  readOnly
                  style={{ ...inputStyle, background: 'var(--ivory-dim)', cursor: 'not-allowed', opacity: 0.7 }}
                />
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>Email cannot be changed</p>
              </div>

              <div>
                <label style={LabelStyle}>Currency</label>
                <select
                  value={currency}
                  onChange={e => setCurrency(e.target.value as CurrencyCode)}
                  style={{ ...inputStyle, cursor: 'pointer' }}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--terracotta)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
                >
                  <option value="INR">₹ INR — Indian Rupee</option>
                  <option value="USD">$ USD — US Dollar</option>
                  <option value="EUR">€ EUR — Euro</option>
                  <option value="GBP">£ GBP — British Pound</option>
                </select>
              </div>

              <div className="flex items-center gap-4 pt-2">
                <button type="submit" className="btn-primary text-sm px-6 py-2.5 rounded-xl">
                  Save Changes
                </button>
                {savedMessage && (
                  <span className="flex items-center gap-1.5 text-sm font-medium animate-fade-in" style={{ color: 'var(--deep-forest)' }}>
                    <CheckCircle2 className="w-4 h-4" /> Saved!
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {/* Saved cities tab */}
        {tab === 'saved' && (
          <div className="space-y-6">
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {savedCityObjects.length === 0
                ? 'No saved destinations yet. Bookmark cities from the dashboard.'
                : `${savedCityObjects.length} saved ${savedCityObjects.length === 1 ? 'destination' : 'destinations'}`}
            </p>
            {savedCityObjects.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {savedCityObjects.map(city => (
                  <DestinationCard key={city.id} city={city} currency={currency} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ background: 'var(--warm-ivory)' }} />}>
      <ProfileContent />
    </Suspense>
  );
}

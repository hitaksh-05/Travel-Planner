'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { useGlobeTrotterStore, SEED_CITIES } from '@/lib/store';
import { CurrencyCode } from '@/types';
import { DestinationCard } from '@/components/DestinationCard';
import { apiFetch } from '@/lib/apiClient';
import { ReadyMadeItinerary } from '@/types/itinerary';
import { CheckCircle2, RotateCcw, User, Bookmark, Camera, X } from 'lucide-react';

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
  const [profileImage, setProfileImage] = useState(user?.avatar || '');
  const [profileImageError, setProfileImageError] = useState('');
  const profileImageInputRef = useRef<HTMLInputElement>(null);
  const [savedMessage, setSavedMessage] = useState(false);
  const [savedItineraries, setSavedItineraries] = useState<ReadyMadeItinerary[]>([]);

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setName(user.name);
      setCurrency(user.currency);
      setProfileImage(user.avatar || '');
    }
  }, [user]);

  useEffect(() => {
    if (!user?.savedItineraries?.length) {
      setSavedItineraries([]);
      return;
    }
    apiFetch<{ itineraries: ReadyMadeItinerary[] }>('/api/itineraries')
      .then((data) => setSavedItineraries((data.itineraries || []).filter((item) => user.savedItineraries?.includes(item.slug || item.id))))
      .catch(() => setSavedItineraries([]));
  }, [user?.savedItineraries]);

  const savedCityObjects = SEED_CITIES.filter((c) =>
    savedDestinations.some((s) => s.cityId === c.id)
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUser({ name, currency, avatar: profileImage });
    setSavedMessage(true);
    setTimeout(() => setSavedMessage(false), 2500);
  };

  const handleProfileImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setProfileImageError('Choose an image smaller than 5 MB.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProfileImage(String(reader.result));
      setProfileImageError('');
    };
    reader.readAsDataURL(file);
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
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name || 'User'}
                className="w-20 h-20 rounded-2xl object-cover"
                style={{ border: '2px solid var(--border)' }}
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl flex items-center justify-center font-display text-2xl font-bold" style={{ background: 'var(--deep-forest)', color: 'var(--warm-ivory)', border: '2px solid var(--border)' }}>
                {(user?.name || name || 'User').split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
              </div>
            )}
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
                <label style={LabelStyle}>Profile Photo</label>
                <input ref={profileImageInputRef} type="file" accept="image/*" onChange={handleProfileImageChange} className="hidden" />
                <div className="flex items-center gap-4">
                  {profileImage ? <img src={profileImage} alt="Selected profile preview" className="w-16 h-16 rounded-xl object-cover" /> : <div className="w-16 h-16 rounded-xl flex items-center justify-center" style={{ background: 'var(--ivory-dim)', color: 'var(--text-muted)' }}><User className="w-6 h-6" /></div>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => profileImageInputRef.current?.click()} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold" style={{ background: 'var(--deep-forest)', color: 'var(--warm-ivory)' }}><Camera className="w-3.5 h-3.5" /> Change photo</button>
                    {profileImage && <button type="button" onClick={() => { setProfileImage(''); if (profileImageInputRef.current) profileImageInputRef.current.value = ''; }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold" style={{ background: 'var(--ivory-dim)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}><X className="w-3.5 h-3.5" /> Remove</button>}
                  </div>
                </div>
                <p className="text-xs mt-2" style={{ color: profileImageError ? 'var(--terracotta)' : 'var(--text-muted)' }}>{profileImageError || 'JPG, PNG, GIF, or WebP up to 5 MB.'}</p>
              </div>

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
            {savedItineraries.length > 0 && (
              <div className="pt-6 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <h2 className="font-display text-2xl font-bold mb-4" style={{ color: 'var(--deep-forest)' }}>Saved itineraries</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {savedItineraries.map((itinerary) => (
                    <Link key={itinerary.slug || itinerary.id} href={`/itineraries/${itinerary.slug || itinerary.id}`} className="flex gap-4 p-4 rounded-xl" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
                      <img src={itinerary.coverImage} alt="" className="w-20 h-16 rounded-lg object-cover" />
                      <div><p className="font-semibold" style={{ color: 'var(--deep-forest)' }}>{itinerary.title}</p><p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{itinerary.durationDays} days · {itinerary.country}</p></div>
                    </Link>
                  ))}
                </div>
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

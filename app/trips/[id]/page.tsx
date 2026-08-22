'use client';

import React, { useState, use, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  useGlobeTrotterStore,
  calculateTripTotalCost,
  getSmartBudgetOptimizationSuggestions,
  applyTripBudgetOptimization,
  formatCurrency,
  SEED_CITIES,
  SEED_ACTIVITIES,
  getTripDaysCount,
} from '@/lib/store';
import { TripMap } from '@/components/TripMap';
import { BudgetChart } from '@/components/BudgetChart';
import { DestinationCard } from '@/components/DestinationCard';
import { ActivityCard } from '@/components/ActivityCard';
import {
  Compass,
  MapPin,
  Calendar as CalendarIcon,
  Sparkles,
  DollarSign,
  Share2,
  Clock,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  Copy,
  Zap,
  List,
  Grid,
  Check,
  Edit2,
  ExternalLink,
} from 'lucide-react';

interface PageProps {
  params: Promise<{ id: string }>;
}

function TripWorkspaceContent({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';

  const {
    getTrip,
    updateTrip,
    addStopToTrip,
    removeStopFromTrip,
    reorderStops,
    addActivityToTrip,
    addCustomActivity,
    removeActivityFromTrip,
    updateTripActivity,
    addExpenseToTrip,
    removeExpenseFromTrip,
    user,
  } = useGlobeTrotterStore();

  const trip = getTrip(id);
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [activitySearchQuery, setActivitySearchQuery] = useState('');
  const [activityCategoryFilter, setActivityCategoryFilter] = useState('All');
  const [itineraryViewMode, setItineraryViewMode] = useState<'timeline' | 'list' | 'calendar'>('timeline');

  // Custom Activity Modal state
  const [customActModal, setCustomActModal] = useState(false);
  const [customActName, setCustomActName] = useState('');
  const [customActDay, setCustomActDay] = useState(1);
  const [customActTime, setCustomActTime] = useState('14:00');
  const [customActCost, setCustomActCost] = useState(1500);

  // Custom Expense Modal state
  const [customExpModal, setCustomExpModal] = useState(false);
  const [customExpTitle, setCustomExpTitle] = useState('');
  const [customExpCategory, setCustomExpCategory] = useState<'Transport' | 'Accommodation' | 'Activities' | 'Food' | 'Miscellaneous'>('Accommodation');
  const [customExpAmount, setCustomExpAmount] = useState(5000);

  // Copy Link toast
  const [copiedLink, setCopiedLink] = useState(false);

  if (!trip) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-20" style={{ background: 'var(--warm-ivory)' }}>
        <div className="text-center space-y-4 max-w-md">
          <h2 className="font-display text-3xl font-bold" style={{ color: 'var(--deep-forest)' }}>Trip Not Found</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>The requested trip could not be located.</p>
          <Link
            href="/trips"
            className="btn-primary text-xs px-5 py-2.5 rounded-xl inline-flex"
          >
            Return to My Trips
          </Link>
        </div>
      </div>
    );
  }

  const totalCost = calculateTripTotalCost(trip);
  const smartSuggestions = getSmartBudgetOptimizationSuggestions(trip);
  const daysCount = getTripDaysCount(trip);

  const isOverBudget = totalCost > trip.budget;

  // Filter available cities for destinations tab
  const stopCityIds = trip.stops.map((s) => s.cityId);
  const availableCities = SEED_CITIES.filter((c) =>
    c.name.toLowerCase().includes(citySearchQuery.toLowerCase()) ||
    c.country.toLowerCase().includes(citySearchQuery.toLowerCase())
  );

  // Filter available activities for activities tab
  const tripStopCities = trip.stops.map((s) => s.cityId);
  const availableActivities = SEED_ACTIVITIES.filter((a) => {
    const matchesCity = tripStopCities.length === 0 || tripStopCities.includes(a.cityId);
    const matchesSearch = a.name.toLowerCase().includes(activitySearchQuery.toLowerCase());
    const matchesCategory = activityCategoryFilter === 'All' || a.category === activityCategoryFilter;
    return matchesCity && matchesSearch && matchesCategory;
  });

  const handleApplyOptimization = () => {
    const optimized = applyTripBudgetOptimization(trip);
    updateTrip(trip.id, optimized);
  };

  const handleMoveStop = (index: number, direction: 'up' | 'down') => {
    const newStops = [...trip.stops];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newStops.length) return;

    const temp = newStops[index];
    newStops[index] = newStops[targetIdx];
    newStops[targetIdx] = temp;

    reorderStops(
      trip.id,
      newStops.map((s) => s.id)
    );
  };

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}/share/${trip.id}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Compass },
    { id: 'destinations', label: 'Destinations', icon: MapPin, badge: trip.stops.length },
    { id: 'activities', label: 'Activities', icon: Sparkles, badge: SEED_ACTIVITIES.length },
    { id: 'itinerary', label: 'Itinerary', icon: CalendarIcon, badge: trip.activities.length },
    { id: 'budget', label: 'Budget', icon: DollarSign, alert: isOverBudget },
    { id: 'calendar', label: 'Calendar', icon: Grid },
    { id: 'map', label: 'Route Map', icon: MapPin },
    { id: 'share', label: 'Share', icon: Share2 },
  ];

  return (
    <div className="space-y-8 pb-20" style={{ background: 'var(--warm-ivory)', minHeight: '100vh' }}>
      {/* Workspace Top Banner Header */}
      <div className="relative text-white min-h-[260px] flex items-end overflow-hidden" style={{ background: 'var(--deep-forest)' }}>
        <img src={trip.coverImage} alt={trip.name} className="absolute inset-0 w-full h-full object-cover opacity-30" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.95) 10%, rgba(16,38,31,0.4) 100%)' }} />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider backdrop-blur-md"
                style={{ background: 'var(--terracotta)', color: '#F5F1E8' }}
              >
                {trip.status}
              </span>
              <span className="text-xs font-medium flex items-center gap-1.5" style={{ color: '#D8C8AA' }}>
                <CalendarIcon className="w-3.5 h-3.5" style={{ color: 'var(--terracotta)' }} />
                {trip.startDate} → {trip.endDate} ({daysCount} Days)
              </span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">{trip.name}</h1>
            <p className="text-xs max-w-2xl line-clamp-1" style={{ color: 'rgba(216,200,170,0.7)' }}>{trip.description}</p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleCopyShareLink}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold backdrop-blur-md transition-all cursor-pointer"
              style={{ background: 'rgba(245,241,232,0.1)', color: '#F5F1E8', border: '1px solid rgba(216,200,170,0.2)' }}
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-300" /> : <Share2 className="w-4 h-4" style={{ color: '#D8C8AA' }} />}
              <span>{copiedLink ? 'Link Copied!' : 'Share Trip'}</span>
            </button>

            <Link
              href={`/share/${trip.id}`}
              target="_blank"
              className="btn-primary text-xs px-5 py-2.5 rounded-xl"
            >
              <span>Public Preview</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Sub Navigation Bar */}
      <div
        className="sticky top-16 z-40 border-b shadow-xs transition-all"
        style={{ background: 'rgba(245,241,232,0.95)', borderColor: 'var(--border-subtle)', backdropFilter: 'blur(12px)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1.5 overflow-x-auto py-2.5 scrollbar-none">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer"
                  style={{
                    background: isActive ? 'var(--deep-forest)' : 'transparent',
                    color: isActive ? '#F5F1E8' : 'var(--text-secondary)',
                    border: '1px solid',
                    borderColor: isActive ? 'var(--deep-forest)' : 'transparent',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" style={{ color: isActive ? '#D8C8AA' : 'var(--text-muted)' }} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold"
                      style={{
                        background: isActive ? 'rgba(216,200,170,0.2)' : 'var(--sand-light)',
                        color: isActive ? '#D8C8AA' : 'var(--text-secondary)',
                      }}
                    >
                      {tab.badge}
                    </span>
                  )}
                  {tab.alert && <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tab Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ================= OVERVIEW TAB ================= */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-6 rounded-2xl shadow-xs flex items-center justify-between" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <span className="text-xs font-medium uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>Destinations</span>
                  <span className="font-display text-3xl font-bold block mt-1" style={{ color: 'var(--deep-forest)' }}>{trip.stops.length} Cities</span>
                </div>
                <div className="p-3 rounded-xl" style={{ background: 'var(--sand-light)', color: 'var(--terracotta)' }}>
                  <MapPin className="w-6 h-6" />
                </div>
              </div>

              <div className="p-6 rounded-2xl shadow-xs flex items-center justify-between" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <span className="text-xs font-medium uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>Activities</span>
                  <span className="font-display text-3xl font-bold block mt-1" style={{ color: 'var(--deep-forest)' }}>{trip.activities.length} Items</span>
                </div>
                <div className="p-3 rounded-xl" style={{ background: 'var(--sand-light)', color: 'var(--deep-forest)' }}>
                  <Sparkles className="w-6 h-6" />
                </div>
              </div>

              <div className="p-6 rounded-2xl shadow-xs flex items-center justify-between" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <span className="text-xs font-medium uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>Total Cost</span>
                  <span className={`font-display text-3xl font-bold block mt-1 ${isOverBudget ? 'text-red-600' : ''}`} style={{ color: isOverBudget ? '#B86B4B' : 'var(--deep-forest)' }}>
                    {formatCurrency(totalCost, user?.currency)}
                  </span>
                </div>
                <div className="p-3 rounded-xl" style={{ background: 'var(--sand-light)', color: 'var(--deep-forest)' }}>
                  <DollarSign className="w-6 h-6" />
                </div>
              </div>

            </div>

            {/* Over-budget Smart Optimizer Prompt */}
            {isOverBudget && (
              <div
                className="p-6 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm"
                style={{ background: 'rgba(184,107,75,0.08)', border: '1px solid rgba(184,107,75,0.25)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--terracotta)' }}>
                    <AlertCircle className="w-5 h-5" />
                    <span>Your trip is {formatCurrency(totalCost - trip.budget, user?.currency)} over target budget!</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Apply rule-based smart optimization to cut stay and activity costs without sacrificing fun.
                  </p>
                </div>
                <button
                  onClick={handleApplyOptimization}
                  className="btn-primary text-xs px-5 py-2.5 rounded-xl shrink-0"
                >
                  <Zap className="w-4 h-4 fill-white" />
                  <span>Optimize My Trip</span>
                </button>
              </div>
            )}

            {/* Map Preview */}
            <div>
              <div>
                <h3 className="font-display text-xl font-bold mb-3 flex items-center gap-2" style={{ color: 'var(--deep-forest)' }}>
                  <MapPin className="w-4 h-4" style={{ color: 'var(--terracotta)' }} />
                  Interactive Multi-City Map
                </h3>
                <TripMap stops={trip.stops} height="360px" />
              </div>
            </div>

            {/* Route Stops List */}
            <div className="p-8 rounded-3xl shadow-xs space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Trip Route Sequence</h3>
                <button
                  onClick={() => setActiveTab('destinations')}
                  className="text-xs font-bold hover:underline"
                  style={{ color: 'var(--terracotta)' }}
                >
                  + Add / Manage Cities
                </button>
              </div>

              {trip.stops.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  {trip.stops.map((stop, idx) => {
                    const city = SEED_CITIES.find((c) => c.id === stop.cityId);
                    return (
                      <div key={stop.id} className="p-5 rounded-2xl space-y-2" style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}>
                        <div className="flex items-center justify-between">
                          <span className="w-6 h-6 rounded-full text-white font-bold text-xs flex items-center justify-center" style={{ background: 'var(--terracotta)' }}>
                            {idx + 1}
                          </span>
                          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>{stop.durationDays} Days</span>
                        </div>
                        <h4 className="font-display text-lg font-bold" style={{ color: 'var(--deep-forest)' }}>{city?.name || stop.cityId}</h4>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{city?.country}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>No destination cities added yet. Go to Destinations tab!</p>
              )}
            </div>
          </div>
        )}

        {/* ================= DESTINATIONS TAB ================= */}
        {activeTab === 'destinations' && (
          <div className="space-y-8">
            {/* Current Route Stops Section */}
            <div className="p-8 rounded-3xl shadow-xs space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
              <div>
                <h3 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Current Trip Route ({trip.stops.length} Stops)</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Reorder stops or remove cities from your itinerary.</p>
              </div>

              {trip.stops.length > 0 ? (
                <div className="space-y-3">
                  {trip.stops.map((stop, idx) => {
                    const city = SEED_CITIES.find((c) => c.id === stop.cityId);
                    return (
                      <div
                        key={stop.id}
                        className="flex items-center justify-between p-4 rounded-2xl transition-colors"
                        style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                      >
                        <div className="flex items-center gap-4">
                          <span className="w-8 h-8 rounded-xl font-bold text-sm flex items-center justify-center" style={{ background: 'var(--deep-forest)', color: '#F5F1E8' }}>
                            {idx + 1}
                          </span>
                          <img
                            src={city?.image || 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=200&q=80'}
                            alt={city?.name}
                            className="w-12 h-12 rounded-xl object-cover"
                          />
                          <div>
                            <h4 className="font-display text-base font-bold" style={{ color: 'var(--deep-forest)' }}>{city?.name}</h4>
                            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {city?.country} • Est. Daily: {formatCurrency(city?.dailyAvgCost || 5000, user?.currency)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleMoveStop(idx, 'up')}
                            disabled={idx === 0}
                            className="p-2 rounded-lg bg-white border border-stone-200 text-stone-600 disabled:opacity-30 hover:bg-stone-100"
                            title="Move Up"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleMoveStop(idx, 'down')}
                            disabled={idx === trip.stops.length - 1}
                            className="p-2 rounded-lg bg-white border border-stone-200 text-stone-600 disabled:opacity-30 hover:bg-stone-100"
                            title="Move Down"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => removeStopFromTrip(trip.id, stop.id)}
                            className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-600 hover:bg-red-100"
                            title="Remove City"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center rounded-2xl border-2 border-dashed" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>No cities selected for this trip yet.</p>
                </div>
              )}
            </div>

            {/* City Discovery Section */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Add Cities to Trip</h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Browse global destinations and click to add to your route.</p>
                </div>

                <input
                  type="text"
                  value={citySearchQuery}
                  onChange={(e) => setCitySearchQuery(e.target.value)}
                  placeholder="Search city or country..."
                  className="px-4 py-2 rounded-xl text-xs font-medium w-full sm:w-64 outline-none"
                  style={{ background: 'white', border: '1px solid var(--border-subtle)', color: 'var(--dark-charcoal)' }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {availableCities.map((city) => {
                  const isAdded = stopCityIds.includes(city.id);
                  return (
                    <DestinationCard
                      key={city.id}
                      city={city}
                      currency={user?.currency}
                      onSelect={() => {
                        if (isAdded) {
                          const stopToRemove = trip.stops.find((s) => s.cityId === city.id);
                          if (stopToRemove) removeStopFromTrip(trip.id, stopToRemove.id);
                        } else {
                          addStopToTrip(trip.id, city.id);
                        }
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= ACTIVITIES TAB ================= */}
        {activeTab === 'activities' && (
          <div className="space-y-6">
            {/* Header & Category Filters */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 p-4 rounded-2xl shadow-xs" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
                {['All', 'Sightseeing', 'Food', 'Culture', 'Adventure', 'Shopping', 'Entertainment'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActivityCategoryFilter(cat)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                    style={{
                      background: activityCategoryFilter === cat ? 'var(--deep-forest)' : 'var(--ivory-dim)',
                      color: activityCategoryFilter === cat ? '#F5F1E8' : 'var(--text-secondary)',
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Search */}
              <input
                type="text"
                value={activitySearchQuery}
                onChange={(e) => setActivitySearchQuery(e.target.value)}
                placeholder="Search activities..."
                className="px-4 py-2 rounded-xl text-xs font-medium outline-none"
                style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)', color: 'var(--dark-charcoal)' }}
              />
            </div>

            {/* Custom Activity Button */}
            <div className="flex justify-end">
              <button
                onClick={() => setCustomActModal(true)}
                className="btn-dark text-xs px-4 py-2 rounded-xl"
              >
                <Plus className="w-4 h-4" />
                <span>Add Custom Activity</span>
              </button>
            </div>

            {/* Activities Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {availableActivities.map((act) => {
                const isAdded = trip.activities.some((a) => a.activityId === act.id);
                const city = SEED_CITIES.find((c) => c.id === act.cityId);
                return (
                  <ActivityCard
                    key={act.id}
                    activity={act}
                    cityName={city?.name}
                    currency={user?.currency}
                    daysCount={daysCount}
                    isAdded={isAdded}
                    onAdd={(actId, dayIdx) => addActivityToTrip(trip.id, actId, dayIdx)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* ================= ITINERARY BUILDER TAB ================= */}
        {activeTab === 'itinerary' && (
          <div className="space-y-6">
            {/* View Mode Switcher Header */}
            <div className="flex items-center justify-between p-4 rounded-2xl shadow-xs" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
              <div>
                <h3 className="font-display text-xl font-bold" style={{ color: 'var(--deep-forest)' }}>Day-by-Day Itinerary</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Organize daily time slots and schedule activity flow.</p>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'var(--ivory-dim)' }}>
                <button
                  onClick={() => setItineraryViewMode('timeline')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    background: itineraryViewMode === 'timeline' ? 'white' : 'transparent',
                    color: itineraryViewMode === 'timeline' ? 'var(--deep-forest)' : 'var(--text-muted)',
                  }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Timeline</span>
                </button>
                <button
                  onClick={() => setItineraryViewMode('list')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    background: itineraryViewMode === 'list' ? 'white' : 'transparent',
                    color: itineraryViewMode === 'list' ? 'var(--deep-forest)' : 'var(--text-muted)',
                  }}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>List</span>
                </button>
              </div>
            </div>

            {/* Days Loop */}
            <div className="space-y-6">
              {Array.from({ length: daysCount }).map((_, i) => {
                const dayIndex = i + 1;
                const dayActivities = trip.activities.filter((a) => a.dayIndex === dayIndex);

                return (
                  <div key={dayIndex} className="rounded-3xl p-6 shadow-xs space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
                    {/* Day Header */}
                    <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-2xl font-bold text-sm flex items-center justify-center" style={{ background: 'var(--terracotta)', color: '#F5F1E8' }}>
                          D{dayIndex}
                        </span>
                        <div>
                          <h4 className="font-display text-lg font-bold" style={{ color: 'var(--deep-forest)' }}>DAY {dayIndex}</h4>
                          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                            {dayActivities.length} Scheduled Activities
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setCustomActDay(dayIndex);
                          setCustomActModal(true);
                        }}
                        className="btn-primary text-xs px-3.5 py-1.5 rounded-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Activity</span>
                      </button>
                    </div>

                    {/* Day Activities List */}
                    {dayActivities.length > 0 ? (
                      <div className="space-y-3">
                        {dayActivities.map((tAct) => {
                          const seedAct = SEED_ACTIVITIES.find((a) => a.id === tAct.activityId);
                          const title = seedAct?.name || tAct.customName || 'Activity';
                          const cost = tAct.cost || seedAct?.estimatedCost || 0;
                          const image = seedAct?.image || 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=200&q=80';

                          return (
                            <div
                              key={tAct.id}
                              className="flex items-center justify-between p-3.5 rounded-2xl transition-colors"
                              style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                            >
                              <div className="flex items-center gap-3.5">
                                <span className="px-2.5 py-1 rounded-lg font-mono font-bold text-xs" style={{ background: 'var(--sand-light)', color: 'var(--deep-forest)' }}>
                                  {tAct.timeSlot}
                                </span>
                                <img src={image} alt={title} className="w-12 h-12 rounded-xl object-cover" />
                                <div>
                                  <h5 className="font-semibold text-sm" style={{ color: 'var(--dark-charcoal)' }}>{title}</h5>
                                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                    {tAct.category} • {tAct.durationMinutes} mins • {formatCurrency(cost, user?.currency)}
                                  </p>
                                </div>
                              </div>

                              <button
                                onClick={() => removeActivityFromTrip(trip.id, tAct.id)}
                                className="p-2 text-stone-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs italic text-center py-4" style={{ color: 'var(--text-muted)' }}>
                        No activities scheduled for Day {dayIndex}. Browse the Activities tab to add experiences!
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= BUDGET TAB ================= */}
        {activeTab === 'budget' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Trip Budget Analytics</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Category breakdown and spending control.</p>
              </div>

              <div className="flex items-center gap-2">
                {isOverBudget && (
                  <button
                    onClick={handleApplyOptimization}
                    className="btn-primary text-xs px-4 py-2 rounded-xl"
                  >
                    <Zap className="w-4 h-4 fill-white" />
                    <span>Optimize My Trip</span>
                  </button>
                )}

                <button
                  onClick={() => setCustomExpModal(true)}
                  className="btn-dark text-xs px-4 py-2 rounded-xl"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Custom Expense</span>
                </button>
              </div>
            </div>

            <BudgetChart trip={trip} currency={user?.currency} />

            {/* Custom Expenses List */}
            <div className="p-6 rounded-3xl shadow-xs space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
              <h4 className="font-display text-lg font-bold" style={{ color: 'var(--deep-forest)' }}>Recorded Expenses</h4>
              {(trip.customExpenses || []).length > 0 ? (
                <div className="space-y-2">
                  {(trip.customExpenses || []).map((exp) => (
                    <div key={exp.id} className="flex items-center justify-between p-3 rounded-xl text-xs" style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}>
                      <div>
                        <span className="font-bold block" style={{ color: 'var(--dark-charcoal)' }}>{exp.title}</span>
                        <span style={{ color: 'var(--text-muted)' }}>{exp.category} • {exp.date}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`font-bold ${exp.amount < 0 ? 'text-emerald-700' : ''}`} style={{ color: exp.amount >= 0 ? 'var(--deep-forest)' : undefined }}>
                          {formatCurrency(exp.amount, user?.currency)}
                        </span>
                        <button
                          onClick={() => removeExpenseFromTrip(trip.id, exp.id)}
                          className="text-stone-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>No custom expenses recorded yet.</p>
              )}
            </div>
          </div>
        )}

        {/* ================= CALENDAR TAB ================= */}
        {activeTab === 'calendar' && (
          <div className="p-6 rounded-3xl shadow-xs space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-display text-xl font-bold" style={{ color: 'var(--deep-forest)' }}>Trip Calendar Schedule</h3>
            <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
              {Array.from({ length: daysCount }).map((_, i) => {
                const dayIndex = i + 1;
                const acts = trip.activities.filter((a) => a.dayIndex === dayIndex);
                return (
                  <div key={dayIndex} className="p-3 rounded-2xl min-h-[140px]" style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}>
                    <span className="text-xs font-bold block mb-1" style={{ color: 'var(--terracotta)' }}>Day {dayIndex}</span>
                    <div className="space-y-1">
                      {acts.map((a) => {
                        const seed = SEED_ACTIVITIES.find((sa) => sa.id === a.activityId);
                        return (
                          <div key={a.id} className="p-1.5 rounded-lg text-[10px] font-semibold truncate" style={{ background: 'var(--sand-light)', color: 'var(--deep-forest)' }}>
                            {a.timeSlot} {seed?.name || a.customName}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= ROUTE MAP TAB ================= */}
        {activeTab === 'map' && (
          <div className="space-y-4">
            <h3 className="font-display text-xl font-bold" style={{ color: 'var(--deep-forest)' }}>Interactive OpenStreetMap Route</h3>
            <TripMap stops={trip.stops} height="520px" />
          </div>
        )}

        {/* ================= SHARE TAB ================= */}
        {activeTab === 'share' && (
          <div className="max-w-2xl mx-auto p-8 rounded-3xl shadow-xl space-y-6 text-center" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-md" style={{ background: 'var(--deep-forest)', color: '#F5F1E8' }}>
              <Share2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-2xl font-bold" style={{ color: 'var(--deep-forest)' }}>Share Your Itinerary</h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Anyone with this public link can view your itinerary, estimated budget, and interactive map.
              </p>
            </div>

            <div className="p-3 rounded-2xl flex items-center justify-between text-xs font-mono" style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)', color: 'var(--dark-charcoal)' }}>
              <span className="truncate mr-2">{typeof window !== 'undefined' ? `${window.location.origin}/share/${trip.id}` : ''}</span>
              <button
                onClick={handleCopyShareLink}
                className="btn-primary text-xs px-4 py-2 rounded-xl shrink-0"
              >
                {copiedLink ? 'Copied!' : 'Copy Link'}
              </button>
            </div>

            <Link
              href={`/share/${trip.id}`}
              target="_blank"
              className="inline-flex items-center gap-2 text-xs font-bold hover:underline"
              style={{ color: 'var(--terracotta)' }}
            >
              <span>Preview Public View Page</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>

      {/* Modal: Custom Activity */}
      {customActModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(16,38,31,0.7)', backdropFilter: 'blur(8px)' }}>
          <div className="rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-display text-xl font-bold" style={{ color: 'var(--deep-forest)' }}>Add Custom Activity</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Activity Name</label>
                <input
                  type="text"
                  value={customActName}
                  onChange={(e) => setCustomActName(e.target.value)}
                  placeholder="e.g. Sunset drinks at rooftop bar"
                  className="w-full px-3 py-2 rounded-xl outline-none"
                  style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Day</label>
                  <select
                    value={customActDay}
                    onChange={(e) => setCustomActDay(Number(e.target.value))}
                    className="w-full px-2 py-2 rounded-xl outline-none"
                    style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                  >
                    {Array.from({ length: daysCount }).map((_, i) => (
                      <option key={i + 1} value={i + 1}>
                        Day {i + 1}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Time</label>
                  <input
                    type="text"
                    value={customActTime}
                    onChange={(e) => setCustomActTime(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl outline-none"
                    style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Cost (₹)</label>
                  <input
                    type="number"
                    value={customActCost}
                    onChange={(e) => setCustomActCost(Number(e.target.value))}
                    className="w-full px-2 py-2 rounded-xl outline-none"
                    style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCustomActModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold"
                style={{ background: 'var(--ivory-dim)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (customActName) {
                    addCustomActivity(trip.id, customActName, customActDay, customActTime, customActCost);
                    setCustomActModal(false);
                    setCustomActName('');
                  }
                }}
                className="btn-primary text-xs px-4 py-2 rounded-xl"
              >
                Save Activity
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Custom Expense */}
      {customExpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(16,38,31,0.7)', backdropFilter: 'blur(8px)' }}>
          <div className="rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-display text-xl font-bold" style={{ color: 'var(--deep-forest)' }}>Add Custom Expense</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Expense Title</label>
                <input
                  type="text"
                  value={customExpTitle}
                  onChange={(e) => setCustomExpTitle(e.target.value)}
                  placeholder="e.g. Flight booking or Airbnb"
                  className="w-full px-3 py-2 rounded-xl outline-none"
                  style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Category</label>
                  <select
                    value={customExpCategory}
                    onChange={(e) => setCustomExpCategory(e.target.value as any)}
                    className="w-full px-2 py-2 rounded-xl outline-none"
                    style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                  >
                    <option value="Transport">Transport</option>
                    <option value="Accommodation">Accommodation</option>
                    <option value="Activities">Activities</option>
                    <option value="Food">Food</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>Amount (₹)</label>
                  <input
                    type="number"
                    value={customExpAmount}
                    onChange={(e) => setCustomExpAmount(Number(e.target.value))}
                    className="w-full px-2 py-2 rounded-xl outline-none"
                    style={{ background: 'var(--ivory-dim)', border: '1px solid var(--border-subtle)' }}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCustomExpModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold"
                style={{ background: 'var(--ivory-dim)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (customExpTitle) {
                    addExpenseToTrip(trip.id, customExpTitle, customExpCategory, customExpAmount);
                    setCustomExpModal(false);
                    setCustomExpTitle('');
                  }
                }}
                className="btn-primary text-xs px-4 py-2 rounded-xl"
              >
                Add Expense
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TripWorkspacePage({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>Loading workspace...</div>}>
      <TripWorkspaceContent params={params} />
    </Suspense>
  );
}

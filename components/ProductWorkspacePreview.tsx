'use client';

import React, { useState } from 'react';
import {
  MapPin,
  Calendar,
  Clock,
  DollarSign,
  Sparkles,
  Share2,
  CheckCircle2,
  Sliders,
  Plane,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Compass,
} from 'lucide-react';
import { SEED_CITIES } from '@/lib/seedData';
import { formatCurrency } from '@/lib/store';

export function ProductWorkspacePreview() {
  const [activeTab, setActiveTab] = useState<'itinerary' | 'budget' | 'timeline' | 'route'>('itinerary');
  const [selectedDay, setSelectedDay] = useState<number>(1);

  const demoStops = [
    { city: 'Paris', country: 'France', days: 'Days 1-3', dates: 'Jun 12 - Jun 15', cost: '₹36,000' },
    { city: 'Rome', country: 'Italy', days: 'Days 4-6', dates: 'Jun 15 - Jun 18', cost: '₹28,500' },
    { city: 'Tokyo', country: 'Japan', days: 'Days 7-10', dates: 'Jun 18 - Jun 22', cost: '₹44,000' },
  ];

  const sampleActivities = [
    { time: '09:30', name: 'Louvre Museum Masterpieces & Mona Lisa', duration: '2.5 hrs', cost: 1980, tag: 'Culture' },
    { time: '13:00', name: 'Café de Flore & Saint-Germain Pastry Walk', duration: '1.5 hrs', cost: 1200, tag: 'Food' },
    { time: '16:00', name: 'Seine River Sunset Cruise to Eiffel Tower', duration: '2.0 hrs', cost: 2250, tag: 'Sightseeing' },
    { time: '20:00', name: 'Montmartre Bistro Tasting Menu', duration: '2.0 hrs', cost: 3500, tag: 'Food' },
  ];

  const budgetCategories = [
    { name: 'Accommodation', amount: 48000, percent: 44, color: 'bg-emerald-600' },
    { name: 'Activities', amount: 24500, percent: 23, color: 'bg-amber-500' },
    { name: 'Transport & Rail', amount: 21000, percent: 19, color: 'bg-teal-600' },
    { name: 'Dining & Food', amount: 15000, percent: 14, color: 'bg-orange-500' },
  ];

  return (
    <div className="w-full max-w-6xl mx-auto rounded-3xl bg-[#032D22] border border-emerald-800/80 shadow-2xl overflow-hidden text-stone-100 font-sans">
      {/* Top Workspace Header Bar */}
      <div className="bg-[#022018] px-6 py-4 border-b border-emerald-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center font-bold text-sm">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-white">Grand Euro-Asia Summer Escape</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-900/90 text-emerald-300 font-semibold border border-emerald-700">
                Live Trip
              </span>
            </div>
            <p className="text-xs text-stone-400">10 Days • 3 Destinations • Budget: ₹1,20,000</p>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center bg-emerald-950/80 p-1 rounded-xl border border-emerald-800/60 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('itinerary')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'itinerary' ? 'bg-amber-500 text-stone-950 shadow-sm' : 'text-stone-300 hover:text-white'
            }`}
          >
            Itinerary
          </button>
          <button
            onClick={() => setActiveTab('budget')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'budget' ? 'bg-amber-500 text-stone-950 shadow-sm' : 'text-stone-300 hover:text-white'
            }`}
          >
            Budget & Health
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'timeline' ? 'bg-amber-500 text-stone-950 shadow-sm' : 'text-stone-300 hover:text-white'
            }`}
          >
            Timeline & Calendar
          </button>
          <button
            onClick={() => setActiveTab('route')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'route' ? 'bg-amber-500 text-stone-950 shadow-sm' : 'text-stone-300 hover:text-white'
            }`}
          >
            Route Map
          </button>
        </div>
      </div>

      {/* Main Workspace Body */}
      <div className="p-6 sm:p-8 space-y-6">
        {activeTab === 'itinerary' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Stops sequence */}
            <div className="lg:col-span-4 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Destinations Chain</span>
              {demoStops.map((stop, idx) => (
                <div
                  key={stop.city}
                  className="bg-emerald-950/60 p-4 rounded-2xl border border-emerald-800/60 flex items-center justify-between hover:border-amber-400/50 transition-all"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 font-bold text-xs flex items-center justify-center">
                      0{idx + 1}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-white">{stop.city}</h4>
                      <p className="text-[11px] text-stone-400">{stop.dates}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-amber-300">{stop.cost}</span>
                </div>
              ))}

              <div className="bg-emerald-900/30 p-4 rounded-2xl border border-dashed border-emerald-700/60 text-center text-xs text-stone-400">
                + Add Another City Stop
              </div>
            </div>

            {/* Right: Day-by-Day Schedule */}
            <div className="lg:col-span-8 bg-emerald-950/40 p-5 rounded-2xl border border-emerald-800/60 space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-white">Day {selectedDay}: Paris Arrival & Cultural Highlights</span>
                </div>
                <div className="flex gap-1.5 text-xs">
                  {[1, 2, 3, 4].map((d) => (
                    <button
                      key={d}
                      onClick={() => setSelectedDay(d)}
                      className={`px-2.5 py-1 rounded-md font-semibold ${
                        selectedDay === d ? 'bg-amber-500 text-stone-950' : 'bg-emerald-900/60 text-stone-300'
                      }`}
                    >
                      Day {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Activity Timeline List */}
              <div className="space-y-3">
                {sampleActivities.map((act) => (
                  <div
                    key={act.name}
                    className="p-3.5 rounded-xl bg-emerald-900/40 border border-emerald-700/40 flex items-center justify-between gap-3 hover:bg-emerald-900/70 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="text-xs font-mono font-bold text-amber-400 bg-emerald-950 px-2 py-1 rounded-md border border-emerald-800">
                        {act.time}
                      </div>
                      <div>
                        <h5 className="font-semibold text-xs text-white">{act.name}</h5>
                        <p className="text-[10px] text-stone-400">
                          {act.duration} • <span className="text-emerald-400">{act.tag}</span>
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-stone-200">₹{act.cost.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'budget' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Budget Breakdown */}
            <div className="bg-emerald-950/60 p-6 rounded-2xl border border-emerald-800/80 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Cost Breakdown</span>
                <span className="text-sm font-extrabold text-amber-300">Total: ₹1,08,500</span>
              </div>

              <div className="space-y-3 pt-1">
                {budgetCategories.map((cat) => (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-stone-300">{cat.name}</span>
                      <span className="font-bold text-white">₹{cat.amount.toLocaleString()} ({cat.percent}%)</span>
                    </div>
                    <div className="w-full h-2 bg-emerald-900/60 rounded-full overflow-hidden">
                      <div className={`h-full ${cat.color}`} style={{ width: `${cat.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="bg-emerald-950/60 p-6 rounded-2xl border border-emerald-800/80 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">10-Day Multi-City Master Timeline</span>
              <span className="text-xs text-stone-400">Jun 12 - Jun 22</span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 text-center pt-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-xl border text-xs ${
                    i < 3
                      ? 'bg-emerald-800/60 border-emerald-600 text-white'
                      : i < 6
                      ? 'bg-amber-900/40 border-amber-600 text-white'
                      : 'bg-teal-900/40 border-teal-600 text-white'
                  }`}
                >
                  <span className="block font-bold text-amber-300">D{i + 1}</span>
                  <span className="block text-[10px] text-stone-300 mt-1">
                    {i < 3 ? 'Paris' : i < 6 ? 'Rome' : 'Tokyo'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'route' && (
          <div className="bg-emerald-950/60 p-6 rounded-2xl border border-emerald-800/80 space-y-4 text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Global Flight & Transit Paths</span>
            <div className="h-48 rounded-xl bg-emerald-900/40 border border-emerald-700/60 flex flex-col items-center justify-center p-6 text-stone-300 text-xs">
              <Plane className="w-8 h-8 text-amber-400 mb-2 animate-bounce" />
              <p className="font-bold text-white text-sm">Paris (CDG) ➔ Rome (FCO) ➔ Tokyo (HND)</p>
              <p className="text-[11px] text-stone-400 mt-1">
                Estimated Transit Time: 18.5 hrs • Connected via Leaflet OpenStreetMap Engine
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

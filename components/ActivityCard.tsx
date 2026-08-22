'use client';

import React, { useState } from 'react';
import { Activity, CurrencyCode } from '@/types';
import { formatCurrency } from '@/lib/store';
import { Clock, Star, Plus, Check, MapPin, Tag } from 'lucide-react';

interface ActivityCardProps {
  activity: Activity;
  cityName?: string;
  onAdd?: (activityId: string, dayIndex: number) => void;
  daysCount?: number;
  isAdded?: boolean;
  currency?: CurrencyCode;
}

export function ActivityCard({
  activity,
  cityName,
  onAdd,
  daysCount = 5,
  isAdded = false,
  currency = 'INR',
}: ActivityCardProps) {
  const [selectedDay, setSelectedDay] = useState<number>(1);

  const categoryColors: Record<string, string> = {
    Sightseeing: 'bg-blue-100 text-blue-800 border-blue-200',
    Food: 'bg-orange-100 text-orange-800 border-orange-200',
    Culture: 'bg-purple-100 text-purple-800 border-purple-200',
    Adventure: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    Shopping: 'bg-pink-100 text-pink-800 border-pink-200',
    Entertainment: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  };

  const formattedDuration =
    activity.durationMinutes >= 60
      ? `${(activity.durationMinutes / 60).toFixed(1).replace('.0', '')} hrs`
      : `${activity.durationMinutes} mins`;

  return (
    <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs hover:shadow-lg transition-all duration-300 overflow-hidden flex flex-col justify-between">
      {/* Activity Image */}
      <div className="relative h-40 w-full overflow-hidden bg-stone-100">
        <img
          src={activity.image}
          alt={activity.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-stone-900/60 via-transparent to-transparent" />

        {/* Category Pill */}
        <div className="absolute top-3 left-3">
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border backdrop-blur-md ${
              categoryColors[activity.category] || 'bg-stone-100 text-stone-800'
            }`}
          >
            {activity.category}
          </span>
        </div>

        {/* Rating Badge */}
        <div className="absolute top-3 right-3 flex items-center gap-1 bg-stone-900/80 backdrop-blur-md px-2 py-0.5 rounded-full text-white text-xs font-semibold border border-white/10">
          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
          <span>{activity.rating}</span>
        </div>

        {cityName && (
          <div className="absolute bottom-2.5 left-3 text-white text-xs font-medium flex items-center gap-1">
            <MapPin className="w-3 h-3 text-amber-400" />
            <span>{cityName}</span>
          </div>
        )}
      </div>

      {/* Body Info */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <h4 className="text-sm font-bold text-stone-900 line-clamp-1 mb-1">{activity.name}</h4>
          <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed">{activity.description}</p>
        </div>

        <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1 text-stone-500 font-medium">
            <Clock className="w-3.5 h-3.5 text-stone-400" />
            <span>{formattedDuration}</span>
          </div>

          <div className="font-bold text-stone-900 text-sm">
            {activity.estimatedCost === 0 ? (
              <span className="text-emerald-700 font-bold text-xs uppercase bg-emerald-50 px-2 py-0.5 rounded-md">
                Free
              </span>
            ) : (
              formatCurrency(activity.estimatedCost, currency)
            )}
          </div>
        </div>

        {/* Add Controls */}
        {onAdd && (
          <div className="flex items-center gap-2 pt-1">
            <select
              value={selectedDay}
              onChange={(e) => setSelectedDay(Number(e.target.value))}
              className="bg-stone-100 border border-stone-200 rounded-xl px-2.5 py-1.5 text-xs text-stone-800 font-medium focus:outline-hidden"
            >
              {Array.from({ length: daysCount }).map((_, i) => (
                <option key={i + 1} value={i + 1}>
                  Day {i + 1}
                </option>
              ))}
            </select>

            <button
              onClick={() => onAdd(activity.id, selectedDay)}
              className={`flex-1 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                isAdded
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-stone-900 hover:bg-amber-600 text-white shadow-xs'
              }`}
            >
              {isAdded ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Day {selectedDay}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

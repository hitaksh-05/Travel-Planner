'use client';

import React from 'react';
import { Trip, CurrencyCode } from '@/types';
import { calculateCategoryBreakdown, calculateTripTotalCost, formatCurrency } from '@/lib/store';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { DollarSign, AlertCircle, PieChart as PieIcon, BarChart2 } from 'lucide-react';

interface BudgetChartProps {
  trip: Trip;
  currency?: CurrencyCode;
}

export function BudgetChart({ trip, currency = 'INR' }: BudgetChartProps) {
  const breakdown = calculateCategoryBreakdown(trip);
  const totalCost = calculateTripTotalCost(trip);
  const budget = trip.budget || 50000;
  const isOver = totalCost > budget;

  // Prepare data for PieChart
  const pieData = Object.entries(breakdown)
    .filter(([_, val]) => val > 0)
    .map(([key, val]) => ({
      name: key,
      value: val,
    }));

  const COLORS = ['#F59E0B', '#3B82F6', '#10B981', '#EC4899', '#8B5CF6'];

  // Prepare data for Day-by-Day BarChart
  const daysCount = Math.max(1, trip.stops.length ? trip.stops.reduce((s, stop) => s + stop.durationDays, 0) : 5);
  const dayData = Array.from({ length: daysCount }).map((_, i) => {
    const dayIndex = i + 1;
    const dayActivitiesCost = trip.activities
      .filter((a) => a.dayIndex === dayIndex)
      .reduce((sum, a) => sum + (a.cost || 0), 0);
    return {
      day: `Day ${dayIndex}`,
      Cost: dayActivitiesCost + Math.round(breakdown.Accommodation / daysCount + breakdown.Food / daysCount),
    };
  });

  return (
    <div className="space-y-6">
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium block uppercase tracking-wider">Target Budget</span>
          <span className="text-xl font-bold text-stone-900">{formatCurrency(budget, currency)}</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium block uppercase tracking-wider">Est. Total Cost</span>
          <span className={`text-xl font-bold ${isOver ? 'text-red-600' : 'text-stone-900'}`}>
            {formatCurrency(totalCost, currency)}
          </span>
        </div>

        <div className={`p-4 rounded-2xl border shadow-xs ${isOver ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <span className="text-xs font-medium block uppercase tracking-wider text-stone-600">
            {isOver ? 'Over Budget By' : 'Remaining Budget'}
          </span>
          <span className={`text-xl font-bold ${isOver ? 'text-red-700' : 'text-emerald-700'}`}>
            {formatCurrency(Math.abs(totalCost - budget), currency)}
          </span>
        </div>
      </div>

      {/* Warning banner if over budget */}
      {isOver && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-2xl flex items-center gap-3 text-xs font-medium">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div>
            <p className="font-bold">Trip Budget Exceeded</p>
            <p className="text-red-700">
              Estimated expenses exceed your allocated budget by {formatCurrency(totalCost - budget, currency)}. Click "Smart Optimize" to automatically reduce stay and activity costs.
            </p>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown Pie Chart */}
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs">
          <h4 className="text-sm font-bold text-stone-900 mb-4 flex items-center gap-2">
            <PieIcon className="w-4 h-4 text-amber-500" />
            Category Expense Breakdown
          </h4>
          <div className="h-64 w-full">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {pieData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any) => formatCurrency(Number(value), currency)}
                    contentStyle={{ borderRadius: '12px', borderColor: '#E7E5E4' }}
                  />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-stone-400">
                No expense data available
              </div>
            )}
          </div>
        </div>

        {/* Daily Spending Bar Chart */}
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs">
          <h4 className="text-sm font-bold text-stone-900 mb-4 flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-amber-500" />
            Estimated Daily Spending
          </h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dayData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F5F5F4" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#78716C' }} />
                <YAxis tick={{ fontSize: 11, fill: '#78716C' }} />
                <Tooltip
                  formatter={(value: any) => formatCurrency(Number(value), currency)}
                  contentStyle={{ borderRadius: '12px', borderColor: '#E7E5E4' }}
                />
                <Bar dataKey="Cost" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

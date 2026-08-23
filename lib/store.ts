import { useState, useEffect, useCallback } from 'react';
import {
  Trip,
  City,
  Activity,
  User,
  SavedDestination,
  BudgetOptimizationSuggestion,
  CurrencyCode,
  ExpenseCategory,
  TripStop,
  TripActivity,
  Expense,
} from '@/types';
import { SEED_CITIES, SEED_ACTIVITIES, DEFAULT_USER } from './seedData';
import { apiFetch } from './apiClient';
export { SEED_CITIES, SEED_ACTIVITIES } from './seedData';

const STORAGE_KEY = 'globetrotter_data_v1';

interface StoreState {
  trips: Trip[];
  user: User;
  savedDestinations: SavedDestination[];
  cities: City[];
  activities: Activity[];
  isLoading: boolean;
}

function getInitialState(): StoreState {
  if (typeof window === 'undefined') {
    return {
      trips: [],
      user: DEFAULT_USER,
      savedDestinations: [],
      cities: SEED_CITIES,
      activities: SEED_ACTIVITIES,
      isLoading: false,
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        trips: [],
        user: parsed.user || DEFAULT_USER,
        savedDestinations: parsed.savedDestinations || [],
        cities: SEED_CITIES,
        activities: SEED_ACTIVITIES,
        isLoading: false,
      };
    }
  } catch (e) {
    console.error('Failed to parse local storage', e);
  }

  return {
    trips: [],
    user: DEFAULT_USER,
    savedDestinations: [],
    cities: SEED_CITIES,
    activities: SEED_ACTIVITIES,
    isLoading: false,
  };
}

let globalState: StoreState = getInitialState();
const listeners = new Set<() => void>();

function notifyListeners() {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          trips: globalState.trips,
          user: globalState.user,
          savedDestinations: globalState.savedDestinations,
        })
      );
    } catch (e) {
      console.error('Failed to save to local storage', e);
    }
  }
  listeners.forEach((listener) => listener());
}

export function useGlobeTrotterStore() {
  const [state, setState] = useState<StoreState>(globalState);

  // Sync with API on mount
  const syncWithServer = useCallback(async () => {
    try {
      // 1. Fetch user trips from MongoDB API
      const tripsData = await apiFetch<{ success: boolean; trips: any[] }>('/api/trips').catch(() => null);
      if (tripsData && tripsData.trips && Array.isArray(tripsData.trips)) {
        const formattedTrips: Trip[] = tripsData.trips.map((t) => ({
          id: t._id || t.id,
          name: t.name,
          description: t.description,
          coverImage: t.coverImage,
          startDate: t.startDate,
          endDate: t.endDate,
          budget: t.budget,
          status: t.status,
          stops: t.stops || [],
          activities: t.activities || [],
          customExpenses: t.customExpenses || [],
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        }));
        globalState.trips = formattedTrips;
      }

      // 2. Fetch user profile
      const authData = await apiFetch<{ success: boolean; user: any }>('/api/auth/me').catch(() => null);
      if (authData && authData.user) {
        globalState.user = {
          id: authData.user.id,
          name: authData.user.name,
          email: authData.user.email,
          avatar: authData.user.profileImage || globalState.user.avatar,
          currency: authData.user.currency || 'INR',
          language: authData.user.language || 'en',
          role: authData.user.role || 'user',
          savedItineraries: authData.user.savedItineraries || [],
        };
        globalState.savedDestinations = (authData.user.savedDestinations || []).map((saved: any) => ({
          id: saved._id || `saved-${saved.cityId}`,
          cityId: saved.cityId,
          addedAt: saved.addedAt || new Date().toISOString(),
        }));
      }

      notifyListeners();
    } catch (err) {
      console.warn('API sync warning:', err);
    }
  }, []);

  useEffect(() => {
    setState(globalState);
    const listener = () => setState({ ...globalState });
    listeners.add(listener);

    syncWithServer();

    return () => {
      listeners.delete(listener);
    };
  }, [syncWithServer]);

  return {
    ...state,

    // Trip actions
    getTrip: (id: string) => globalState.trips.find((t) => t.id === id || (t as any)._id === id),

    createTrip: async (tripData: Partial<Trip>) => {
      const newTrip: Trip = {
        id: `trip-${Date.now()}`,
        name: tripData.name || 'New Dream Trip',
        startDate: tripData.startDate || new Date().toISOString().split('T')[0],
        endDate: tripData.endDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        description: tripData.description || 'Custom personal travel itinerary.',
        budget: tripData.budget || 50000,
        coverImage:
          tripData.coverImage ||
          'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80',
        status: 'upcoming',
        stops: tripData.stops || [],
        activities: tripData.activities || [],
        customExpenses: tripData.customExpenses || [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res = await apiFetch<{ success: boolean; trip: any }>('/api/trips', {
        method: 'POST',
        body: JSON.stringify({
          name: newTrip.name,
          description: newTrip.description,
          coverImage: newTrip.coverImage,
          startDate: newTrip.startDate,
          endDate: newTrip.endDate,
          budget: newTrip.budget,
          stops: newTrip.stops,
          activities: newTrip.activities,
          customExpenses: newTrip.customExpenses,
        }),
      });

      const savedTrip = res.trip;
      const persistedTrip: Trip = {
        ...newTrip,
        id: savedTrip._id || savedTrip.id,
        createdAt: savedTrip.createdAt || newTrip.createdAt,
        updatedAt: savedTrip.updatedAt || newTrip.updatedAt,
      };
      globalState.trips = [persistedTrip, ...globalState.trips];
      notifyListeners();
      return persistedTrip;
    },

    updateTrip: (id: string, updates: Partial<Trip>) => {
      globalState.trips = globalState.trips.map((t) =>
        t.id === id || (t as any)._id === id ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t
      );
      notifyListeners();

      // Persist to MongoDB backend
      apiFetch(`/api/trips/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }).catch((err) => console.warn('Trip update API error:', err));
    },

    deleteTrip: (id: string) => {
      globalState.trips = globalState.trips.filter((t) => t.id !== id && (t as any)._id !== id);
      notifyListeners();

      // Persist to MongoDB backend
      apiFetch(`/api/trips/${id}`, {
        method: 'DELETE',
      }).catch((err) => console.warn('Trip delete API error:', err));
    },

    duplicateTrip: (id: string) => {
      const existing = globalState.trips.find((t) => t.id === id || (t as any)._id === id);
      if (!existing) return null;

      const cloned: Trip = {
        ...existing,
        id: `trip-copy-${Date.now()}`,
        name: `${existing.name} (Copy)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      globalState.trips = [cloned, ...globalState.trips];
      notifyListeners();

      // Persist to MongoDB backend
      apiFetch<{ success: boolean; trip: any }>(`/api/trips/${id}/copy`, {
        method: 'POST',
      })
        .then((res) => {
          if (res.trip) {
            const dbId = res.trip._id || res.trip.id;
            globalState.trips = globalState.trips.map((t) =>
              t.id === cloned.id ? { ...t, id: dbId } : t
            );
            notifyListeners();
          }
        })
        .catch((err) => console.warn('Trip copy API error:', err));

      return cloned;
    },

    // Stop actions
    addStopToTrip: (tripId: string, cityId: string) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      const newStop: TripStop = {
        id: `stop-${Date.now()}`,
        tripId,
        cityId,
        order: trip.stops.length + 1,
        startDate: trip.startDate,
        endDate: trip.endDate,
        durationDays: 3,
      };
      trip.stops = [...trip.stops, newStop];
      trip.updatedAt = new Date().toISOString();
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stops: trip.stops }),
      }).catch(() => {});
    },

    removeStopFromTrip: (tripId: string, stopId: string) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      trip.stops = trip.stops.filter((s) => s.id !== stopId);
      trip.stops.forEach((s, idx) => {
        s.order = idx + 1;
      });
      trip.activities = trip.activities.filter((a) => a.stopId !== stopId);
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stops: trip.stops, activities: trip.activities }),
      }).catch(() => {});
    },

    reorderStops: (tripId: string, stopIdsInOrder: string[]) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      const stopMap = new Map(trip.stops.map((s) => [s.id, s]));
      const newStops: TripStop[] = [];
      stopIdsInOrder.forEach((id, idx) => {
        const stop = stopMap.get(id);
        if (stop) {
          stop.order = idx + 1;
          newStops.push(stop);
        }
      });
      trip.stops = newStops;
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stops: trip.stops }),
      }).catch(() => {});
    },

    // Activity actions
    addActivityToTrip: (tripId: string, activityId: string, dayIndex: number = 1, timeSlot: string = '10:00') => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      const activity = globalState.activities.find((a) => a.id === activityId);
      if (!trip || !activity) return;

      const newTripAct: TripActivity = {
        id: `tact-${Date.now()}`,
        tripId,
        activityId,
        dayIndex,
        timeSlot,
        durationMinutes: activity.durationMinutes,
        cost: activity.estimatedCost,
        category: activity.category,
        completed: false,
      };
      trip.activities = [...trip.activities, newTripAct];
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ activities: trip.activities }),
      }).catch(() => {});
    },

    addCustomActivity: (tripId: string, name: string, dayIndex: number, timeSlot: string, cost: number) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      const newCustom: TripActivity = {
        id: `tact-cust-${Date.now()}`,
        tripId,
        customName: name,
        dayIndex,
        timeSlot,
        durationMinutes: 60,
        cost,
        category: 'Sightseeing',
        completed: false,
      };
      trip.activities = [...trip.activities, newCustom];
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ activities: trip.activities }),
      }).catch(() => {});
    },

    removeActivityFromTrip: (tripId: string, tripActivityId: string) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      trip.activities = trip.activities.filter((a) => a.id !== tripActivityId);
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ activities: trip.activities }),
      }).catch(() => {});
    },

    updateTripActivity: (tripId: string, tripActivityId: string, updates: Partial<TripActivity>) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      trip.activities = trip.activities.map((a) => (a.id === tripActivityId ? { ...a, ...updates } : a));
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ activities: trip.activities }),
      }).catch(() => {});
    },

    // Expense actions
    addExpenseToTrip: (tripId: string, title: string, category: ExpenseCategory, amount: number) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      const newExp: Expense = {
        id: `exp-${Date.now()}`,
        tripId,
        title,
        category,
        amount,
        date: new Date().toISOString().split('T')[0],
      };
      trip.customExpenses = [...(trip.customExpenses || []), newExp];
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ customExpenses: trip.customExpenses }),
      }).catch(() => {});
    },

    removeExpenseFromTrip: (tripId: string, expenseId: string) => {
      const trip = globalState.trips.find((t) => t.id === tripId || (t as any)._id === tripId);
      if (!trip) return;
      trip.customExpenses = (trip.customExpenses || []).filter((e) => e.id !== expenseId);
      notifyListeners();

      apiFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify({ customExpenses: trip.customExpenses }),
      }).catch(() => {});
    },

    // User & Saved destinations
    updateUser: (updates: Partial<User>) => {
      globalState.user = { ...globalState.user, ...updates };
      notifyListeners();

      apiFetch('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }).catch(() => {});
    },

    toggleSaveDestination: async (cityId: string) => {
      const exists = globalState.savedDestinations.some((s) => s.cityId === cityId);
      if (exists) {
        globalState.savedDestinations = globalState.savedDestinations.filter((s) => s.cityId !== cityId);
      } else {
        globalState.savedDestinations = [
          ...globalState.savedDestinations,
          { id: `saved-${Date.now()}`, cityId, addedAt: new Date().toISOString() },
        ];
      }
      notifyListeners();

      try {
        await apiFetch('/api/user/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            savedDestinations: globalState.savedDestinations.map(({ cityId: savedCityId, addedAt }) => ({
              cityId: savedCityId,
              addedAt,
            })),
          }),
        });
      } catch (error) {
        console.warn('Saved destination sync warning:', error);
      }
    },

    resetDemoData: () => {
      globalState = {
        trips: [],
        user: DEFAULT_USER,
        savedDestinations: [{ id: 'saved-1', cityId: 'paris', addedAt: new Date().toISOString() }],
        cities: SEED_CITIES,
        activities: SEED_ACTIVITIES,
        isLoading: false,
      };
      notifyListeners();
    },
  };
}

// Utility functions for calculation
export function calculateTripTotalCost(trip: Trip): number {
  const activitiesCost = (trip.activities || []).reduce((sum, a) => sum + (a.cost || 0), 0);
  const customExpensesCost = (trip.customExpenses || []).reduce((sum, e) => sum + (e.amount || 0), 0);

  let cityAvgCost = 0;
  (trip.stops || []).forEach((stop) => {
    const city = SEED_CITIES.find((c) => c.id === stop.cityId);
    if (city) {
      cityAvgCost += (city.dailyAvgCost || 5000) * (stop.durationDays || 2);
    }
  });

  if ((trip.customExpenses || []).length > 0) {
    return activitiesCost + customExpensesCost;
  }
  return activitiesCost + Math.round(cityAvgCost * 0.7);
}

export function calculateCategoryBreakdown(trip: Trip) {
  const breakdown: Record<ExpenseCategory, number> = {
    Transport: 0,
    Accommodation: 0,
    Activities: 0,
    Food: 0,
    Miscellaneous: 0,
  };

  (trip.activities || []).forEach((a) => {
    breakdown.Activities += a.cost || 0;
  });

  (trip.customExpenses || []).forEach((e) => {
    if (breakdown[e.category] !== undefined) {
      breakdown[e.category] += e.amount;
    } else {
      breakdown.Miscellaneous += e.amount;
    }
  });

  if (breakdown.Accommodation === 0 && (trip.stops || []).length > 0) {
    let estAccom = 0;
    trip.stops.forEach((s) => {
      const city = SEED_CITIES.find((c) => c.id === s.cityId);
      estAccom += (city?.dailyAvgCost || 6000) * 0.4 * (s.durationDays || 2);
    });
    breakdown.Accommodation = Math.round(estAccom);
  }

  if (breakdown.Food === 0 && (trip.stops || []).length > 0) {
    let estFood = 0;
    trip.stops.forEach((s) => {
      const city = SEED_CITIES.find((c) => c.id === s.cityId);
      estFood += (city?.dailyAvgCost || 6000) * 0.3 * (s.durationDays || 2);
    });
    breakdown.Food = Math.round(estFood);
  }

  return breakdown;
}

export function getSmartBudgetOptimizationSuggestions(trip: Trip): BudgetOptimizationSuggestion[] {
  const totalCost = calculateTripTotalCost(trip);
  const overflow = totalCost - trip.budget;
  const suggestions: BudgetOptimizationSuggestion[] = [];

  if (overflow <= 0) {
    return [
      {
        id: 'sugg-on-track',
        type: 'accommodation',
        title: 'Trip is within budget!',
        description: 'Your estimated costs are within your target budget.',
        potentialSavings: 0,
        actionKey: 'none',
      },
    ];
  }

  const breakdown = calculateCategoryBreakdown(trip);
  if (breakdown.Accommodation > 10000) {
    const accomSaving = Math.round(breakdown.Accommodation * 0.25);
    suggestions.push({
      id: 'sugg-accom',
      type: 'accommodation',
      title: 'Opt for Boutique 3-Star Stays',
      description: 'Switching from luxury resorts to highly-rated boutique hotels will save approximately 25% on stay costs.',
      potentialSavings: accomSaving,
      actionKey: 'trim_accommodation',
    });
  }

  const highCostAct = (trip.activities || []).filter((a) => a.cost > 3000);
  if (highCostAct.length > 0) {
    const actSaving = highCostAct.reduce((sum, a) => sum + Math.round(a.cost * 0.4), 0);
    suggestions.push({
      id: 'sugg-activities',
      type: 'activity',
      title: 'Swap Premium Tours with Self-Guided Walks',
      description: `Replace ${highCostAct.length} high-cost private guided tours with top-rated self-guided walking routes.`,
      potentialSavings: actSaving,
      actionKey: 'trim_activities',
    });
  }

  if (breakdown.Food > 8000) {
    const foodSaving = Math.round(breakdown.Food * 0.2);
    suggestions.push({
      id: 'sugg-food',
      type: 'food',
      title: 'Mix Fine Dining with Local Street Markets',
      description: 'Enjoy lunch at famous local markets and food halls instead of sit-down restaurants every meal.',
      potentialSavings: foodSaving,
      actionKey: 'trim_food',
    });
  }

  return suggestions;
}

export function applyTripBudgetOptimization(trip: Trip): Trip {
  const totalCost = calculateTripTotalCost(trip);
  const overflow = totalCost - trip.budget;

  if (overflow <= 0) return trip;

  const updatedActivities = (trip.activities || []).map((a) => {
    if (a.cost > 2500) {
      return { ...a, cost: Math.round(a.cost * 0.7) };
    }
    return a;
  });

  const customExp = [...(trip.customExpenses || [])];
  const accomExp = customExp.find((e) => e.category === 'Accommodation');
  if (accomExp && accomExp.amount > 10000) {
    accomExp.amount = Math.round(accomExp.amount * 0.75);
  } else {
    customExp.push({
      id: `exp-opt-${Date.now()}`,
      tripId: trip.id,
      title: 'Smart Hotel Bundle Discount',
      category: 'Accommodation',
      amount: -Math.min(overflow, 15000),
      date: new Date().toISOString().split('T')[0],
    });
  }

  return {
    ...trip,
    activities: updatedActivities,
    customExpenses: customExp,
    updatedAt: new Date().toISOString(),
  };
}

export function getTripDaysCount(trip: Trip): number {
  if (!trip.startDate || !trip.endDate) return 7;
  const start = new Date(trip.startDate).getTime();
  const end = new Date(trip.endDate).getTime();
  const diff = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const symbols: Record<CurrencyCode, string> = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
  };
  const multipliers: Record<CurrencyCode, number> = {
    INR: 1,
    USD: 0.012,
    EUR: 0.011,
    GBP: 0.0094,
  };

  const converted = Math.round(amount * (multipliers[currency] || 1));
  const symbol = symbols[currency] || '₹';

  return `${symbol}${converted.toLocaleString()}`;
}

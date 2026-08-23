export type ExpenseCategory = 'Transport' | 'Accommodation' | 'Activities' | 'Food' | 'Miscellaneous';
export type ActivityCategory = 'Sightseeing' | 'Food' | 'Culture' | 'Adventure' | 'Shopping' | 'Entertainment';
export type CostIndex = 'Budget' | 'Moderate' | 'Luxury';
export type TripStatus = 'upcoming' | 'ongoing' | 'completed';
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface City {
  id: string;
  name: string;
  country: string;
  region: string;
  image: string;
  description: string;
  costIndex: CostIndex;
  dailyAvgCost: number; // in base currency (INR)
  popularity: number; // 1-100
  lat: number;
  lng: number;
}

export interface Activity {
  id: string;
  cityId: string;
  name: string;
  category: ActivityCategory;
  description: string;
  durationMinutes: number;
  estimatedCost: number; // in base currency (INR)
  image: string;
  rating: number; // 1-5
}

export interface TripStop {
  id: string;
  tripId: string;
  cityId: string;
  order: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationDays: number;
}

export interface TripActivity {
  id: string;
  tripId: string;
  activityId?: string; // Optional if custom user activity
  customName?: string;
  stopId?: string;
  dayIndex: number; // 1-based day index (Day 1, Day 2, etc.)
  timeSlot: string; // e.g., "09:00", "14:00"
  durationMinutes: number;
  cost: number;
  category: ActivityCategory | 'Other';
  completed?: boolean;
  notes?: string;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  cityId?: string;
}

export interface Trip {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  description: string;
  budget: number;
  coverImage: string;
  status: TripStatus;
  stops: TripStop[];
  activities: TripActivity[];
  customExpenses?: Expense[];
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  currency: CurrencyCode;
  language: string;
  role: 'user' | 'admin';
  savedItineraries?: string[];
}

export interface SavedDestination {
  id: string;
  cityId: string;
  addedAt: string;
}

export interface BudgetOptimizationSuggestion {
  id: string;
  type: 'accommodation' | 'activity' | 'duration' | 'food';
  title: string;
  description: string;
  potentialSavings: number;
  actionKey: string;
}

export const COST_LEVELS = ['budget', 'moderate', 'luxury'] as const;
export type CostLevel = (typeof COST_LEVELS)[number];

export const BUDGET_CATEGORIES = ['budget', 'moderate', 'premium'] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const ACTIVITY_CATEGORIES = [
  'sightseeing',
  'food',
  'culture',
  'adventure',
  'shopping',
  'entertainment',
  'other',
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export interface City {
  key: string;
  name: string;
  countryName: string;
  /** ISO 3166-1 alpha-2. */
  countryCode: string;
  region: string;
  lat: number;
  lng: number;
  imageUrl: string | null;
  description: string;
  costLevel: CostLevel;
  /** Rough estimate per person. */
  dailyCostInr: number;
  /** 0-100, only for display order. */
  popularity: number;
}

export interface Activity {
  key: string;
  name: string;
  category: ActivityCategory;
  description: string;
  imageUrl: string | null;
  /** Per person. */
  costInr: number;
  durationMin: number;
}

/** A ready-made trip's guide price, split up. */
export interface CostBreakdown {
  accommodation: number;
  food: number;
  localTransport: number;
  intercityTransport: number;
  activities: number;
  miscellaneous: number;
}

/** The logged-in person, as sent to their own browser. */
export interface Me {
  id: string;
  name: string;
  email: string;
  emailConfirmed: boolean;
  currency: string;
  role: 'user' | 'admin';
  photoUrl: string | null;
  savedCityKeys: string[];
  savedItineraryKeys: string[];
}

export type ErrorCode =
  | 'BAD_INPUT'
  | 'LOGIN_REQUIRED'
  | 'LOGIN_FAILED'
  | 'WRONG_PASSWORD'
  | 'LINK_INVALID'
  | 'EMAIL_UNCONFIRMED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'CONFIRM_REQUIRED'
  | 'STALE_VERSION'
  | 'LIMIT_REACHED'
  | 'IN_USE'
  | 'TOO_LARGE'
  | 'RATE_LIMITED'
  | 'RATES_UNAVAILABLE'
  | 'EMAIL_QUOTA'
  | 'INTERNAL';

export type ItineraryBudgetCategory = 'Budget' | 'Moderate' | 'Premium';

export interface ReadyMadeDay {
  dayNumber: number;
  city: string;
  title: string;
  description: string;
  activities: string[];
  estimatedCost: number;
  food: number;
  transport: number;
  notes?: string;
}

export interface ReadyMadeItinerary {
  id: string;
  slug: string;
  title: string;
  description: string;
  country: string;
  region: string;
  cities: string[];
  coverImage: string;
  durationDays: number;
  durationNights: number;
  travelStyles: string[];
  bestTime: string;
  budgetCategory: ItineraryBudgetCategory;
  estimatedBudget: number;
  costBreakdown: {
    accommodation: number;
    food: number;
    localTransport: number;
    intercityTransport: number;
    activities: number;
    miscellaneous: number;
  };
  days: ReadyMadeDay[];
  featured: boolean;
  published: boolean;
}

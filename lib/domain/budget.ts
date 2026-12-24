import { addDays, nightsBetween, type DateStr } from './dates';
import { trimToNights } from './itinerary';
import { inrToMinor, splitEvenly } from './money';

export type Category = 'transport' | 'accommodation' | 'activities' | 'food' | 'misc';

export interface BudgetInput {
  startDate: DateStr;
  endDate: DateStr;
  travellers: number;
  currency: string;
  /** Trip-currency units per 1 INR. */
  inrRate: number;
  estimateAccommodation: boolean;
  estimateFood: boolean;
  targetMinor: number | null;
  stops: {
    id: string;
    nights: number;
    /** Per person. */
    dailyCostInr: number;
    /** A cost of null is unknown. */
    activities: { dayOffset: number | null; costMinor: number | null; costBasis: 'person' | 'group' }[];
  }[];
  expenses: { category: Category; amountMinor: number; date: DateStr | null }[];
}

/** What is known of the cost of travel, as expenses. Without a departure, a leg counts on the day its first city is left. */
export function legExpenses(
  legs: { costMinor: number | null; depart: { date: DateStr } | null }[],
  stops: { departure: DateStr }[],
): BudgetInput['expenses'] {
  return legs.flatMap(({ costMinor, depart }, i) =>
    costMinor === null ? [] : [{ category: 'transport', amountMinor: costMinor, date: depart?.date ?? stops[i].departure }],
  );
}

export interface Budget {
  totalMinor: number;
  averageDailyMinor: number;
  remainingMinor: number | null;
  unscheduledMinor: number;
  /** Activities whose price is unknown, so not in any amount here. */
  unpricedActivities: number;
  categories: Record<Category, { totalMinor: number; estimateMinor: number }>;
  days: { date: DateStr; totalMinor: number }[];
}

const ACCOMMODATION_SHARE = 0.4; // of a city's daily cost, per night
const FOOD_SHARE = 0.3; // of a city's daily cost, per day

/** One night or one day of food in a city, weighted by that city's daily cost. */
interface Charge {
  day: number;
  dailyCostInr: number;
}

/**
 * Totals a trip in minor units. Each category is totalled first and then split
 * across days, so days + unscheduled = total = sum of categories exactly.
 */
export function computeBudget(input: BudgetInput): Budget {
  const tripNights = nightsBetween(input.startDate, input.endDate);
  const dayTotals: number[] = new Array(tripNights + 1).fill(0);
  const categories: Budget['categories'] = {
    transport: { totalMinor: 0, estimateMinor: 0 },
    accommodation: { totalMinor: 0, estimateMinor: 0 },
    activities: { totalMinor: 0, estimateMinor: 0 },
    food: { totalMinor: 0, estimateMinor: 0 },
    misc: { totalMinor: 0, estimateMinor: 0 },
  };
  let unscheduledMinor = 0;
  let unpricedActivities = 0;

  // Nights past the end of the trip are not charged.
  const fitted = trimToNights(input.stops, tripNights);
  const nightCharges: Charge[] = [];
  const foodCharges: Charge[] = [];
  let arrival = 0;

  input.stops.forEach(({ dailyCostInr, activities }, i) => {
    const { nights } = fitted[i];
    for (let night = 0; night < nights; night++) {
      nightCharges.push({ day: arrival + night, dailyCostInr });
      foodCharges.push({ day: arrival + night, dailyCostInr });
    }
    // Food follows the city slept in; only the last stop also pays for its departure day.
    if (i === input.stops.length - 1) foodCharges.push({ day: arrival + nights, dailyCostInr });

    for (const { dayOffset, costMinor, costBasis } of activities) {
      if (costMinor === null) {
        unpricedActivities += 1;
        continue;
      }
      const cost = costBasis === 'person' ? costMinor * input.travellers : costMinor;
      categories.activities.totalMinor += cost;
      if (dayOffset !== null && dayOffset >= 0 && dayOffset <= nights) dayTotals[arrival + dayOffset] += cost;
      else unscheduledMinor += cost;
    }
    arrival += nights;
  });

  const addEstimate = (category: 'accommodation' | 'food', share: number, charges: Charge[]) => {
    const weight = charges.reduce((sum, c) => sum + c.dailyCostInr, 0);
    if (weight === 0) return;
    const total = inrToMinor(weight * share * input.travellers, input.currency, input.inrRate);
    categories[category] = { totalMinor: total, estimateMinor: total };
    allocate(total, charges.map((c) => c.dailyCostInr), weight).forEach((amount, i) => {
      dayTotals[charges[i].day] += amount;
    });
  };
  if (input.estimateAccommodation) addEstimate('accommodation', ACCOMMODATION_SHARE, nightCharges);
  if (input.estimateFood) addEstimate('food', FOOD_SHARE, foodCharges);

  let undated = 0;
  const dayOf = new Map(dayTotals.map((_, i) => [addDays(input.startDate, i), i]));
  for (const { category, amountMinor, date } of input.expenses) {
    categories[category].totalMinor += amountMinor;
    // A date outside the trip counts as no date.
    const day = date === null ? undefined : dayOf.get(date);
    if (day === undefined) undated += amountMinor;
    else dayTotals[day] += amountMinor;
  }
  splitEvenly(undated, dayTotals.length).forEach((amount, i) => {
    dayTotals[i] += amount;
  });

  const totalMinor = Object.values(categories).reduce((sum, c) => sum + c.totalMinor, 0);
  return {
    totalMinor,
    averageDailyMinor: Math.round(totalMinor / dayTotals.length),
    remainingMinor: input.targetMinor === null ? null : input.targetMinor - totalMinor,
    unscheduledMinor,
    unpricedActivities,
    categories,
    days: dayTotals.map((dayTotal, i) => ({ date: addDays(input.startDate, i), totalMinor: dayTotal })),
  };
}

/**
 * Splits `total` in proportion to `weights` (in date order), giving the units
 * lost to rounding down to the earliest ones.
 */
function allocate(total: number, weights: number[], weightSum: number): number[] {
  const shares = weights.map((w) => {
    const exact = (total * w) / weightSum;
    const nearest = Math.round(exact);
    // Floating point must not turn a whole share into one unit less.
    return Math.abs(exact - nearest) < 1e-6 ? nearest : Math.floor(exact);
  });
  let leftover = total - shares.reduce((sum, s) => sum + s, 0);
  for (let i = 0; i < shares.length && leftover > 0; i++) {
    if (weights[i] === 0) continue;
    shares[i] += 1;
    leftover -= 1;
  }
  return shares;
}

import { addDays, isDateStr, type DateStr } from './dates';

/** As chosen on the landing page. Empty for what was not. */
export interface TripSearch {
  city: string;
  start: string;
  end: string;
  budget: string;
}

/** The form for a new trip, filled in with them. It survives the way through login and sign-up. */
export function tripLink(search: TripSearch): string {
  const chosen = Object.entries(search).filter(([, value]) => value.trim() !== '');
  return chosen.length ? `/trips/new?${new URLSearchParams(chosen)}` : '/trips/new';
}

/**
 * Anything that may be meant as an amount, such as `₹50,000` or `50k`. The form
 * reads it in its currency, or says that it cannot.
 */
const AMOUNT = /^(?=.*\d)[\p{L}\p{Sc}\d.,'’\s]{1,20}$/u;

/** Whether a budget in such a link gets to the form. */
export const isBudget = (text: string): boolean => AMOUNT.test(text.trim());

/** What such a link fills in, apart from the city. Anyone can write an address, so only what makes sense is taken. */
export function readTripStart(params: Pick<URLSearchParams, 'get'>): { startDate?: DateStr; endDate?: DateStr; target?: string } {
  const start = params.get('start');
  const end = params.get('end');
  const budget = params.get('budget')?.trim();
  return {
    ...(isDateStr(start) && { startDate: start, endDate: isDateStr(end) && end >= start ? end : addDays(start, 7) }),
    ...(budget && isBudget(budget) && { target: budget }),
  };
}

export interface DateRange {
  /** Empty until chosen. */
  start: DateStr | '';
  end: DateStr | '';
}

/** The first press sets the start, the second the end. An earlier day, or a third press, starts again. */
export function pickDate({ start, end }: DateRange, day: DateStr): DateRange {
  return !start || end || day < start ? { start: day, end: '' } : { start, end: day };
}

import type { FindingCode, TripCheck } from '@/lib/domain/check';
import { nightsBetween } from '@/lib/domain/dates';
import type { PlannedActivity, StopView, TripView } from '@/lib/domain/types';

/** More would use up the provider's allowance: a trip can have 10,000. */
export const MAX_ACTIVITIES_SENT = 120;
/** Of the plan as JSON. Letters of many languages take three bytes each, and about as many tokens as three English ones. */
export const MAX_PLAN_BYTES = 24_000;
const MAX_FINDINGS_SENT = 30;
const MAX_NAME = 80;
const MAX_NAME_BYTES = 120;
const MAX_FINDINGS_BYTES = 4_000;

/** What each finding means, or null for those that are kept from the provider: about money, or not to be answered. */
const FINDINGS: Record<FindingCode, string | null> = {
  fullDay: 'this day is very full',
  overfullDay: 'more is planned than fits in this day',
  clash: 'two activities overlap',
  clashOnTheWay: 'two activities in different towns overlap',
  beforeArrival: 'planned before arriving in the town',
  afterDeparture: 'not over when leaving the town',
  beforeDeparture: 'planned before leaving the town before',
  afterArrival: 'not over when arriving in the next town',
  closed: 'the place seems to be closed then',
  closesEarly: 'the place seems to close before the activity is over',
  longLeg: 'travel between these towns takes long',
  legTimes: 'no travel times were entered between these towns',
  unplannedNights: 'nights without a town',
  emptyStop: 'nothing is planned in this town',
  emptyDays: 'days without plans in this town',
  schengen: 'many days in the Schengen area',
  holiday: 'public holiday',
  overTarget: null,
  unpricedActivities: null,
  unpricedTravel: null,
  entry: null,
};
/** The only details of a finding that are sent. Times, opening hours, durations and amounts are not among them. */
const DETAILS = ['name', 'other', 'city', 'from', 'to', 'country', 'count'] as const;

/** Trip texts can hold one. The rest of a text is sent as it is. */
export const withoutEmails = (text: string): string => text.replace(/[^\s@]{1,64}@[^\s@]{1,255}/g, '[email]');

/** In JSON, with the comma after it. */
const bytesOf = (part: unknown): number => Buffer.byteLength(JSON.stringify(part)) + 1;

/** As many from the start as there is room for. */
function firstThatFit<T>(parts: T[], room: number): T[] {
  const end = parts.findIndex((part) => (room -= bytesOf(part)) < 0);
  return end < 0 ? parts : parts.slice(0, end);
}

const short = (text: string): string => {
  let room = MAX_NAME_BYTES;
  const letters = [...withoutEmails(text)].slice(0, MAX_NAME);
  const end = letters.findIndex((letter) => (room -= Buffer.byteLength(letter)) < 0);
  return (end < 0 ? letters : letters.slice(0, end)).join('');
};

export interface Plan {
  /** What the provider gets: towns, dates, activities and findings, by short names of their own instead of ids. */
  sent: object;
  stops: Map<string, StopView>;
  activities: Map<string, { activity: PlannedActivity; stop: StopView }>;
  unseen: number;
}

/**
 * Every field is picked by hand, so that nothing new in a trip is ever sent by
 * itself. Left out are the title, notes, people, money, and all times of day.
 */
export function describePlan(trip: TripView, { findings }: TripCheck): Plan {
  const stops: Plan['stops'] = new Map();
  const activities: Plan['activities'] = new Map();
  const towns = trip.stops.map((stop, i) => {
    const ref = `s${i + 1}`;
    stops.set(ref, stop);
    const leg = trip.legs.find(({ fromStopId }) => fromStopId === stop.id);
    return {
      stop: ref,
      town: short(stop.city.name),
      country: stop.city.countryName,
      arrival: stop.arrival,
      nights: stop.nights,
      ...(leg && { travelToNext: leg.mode, kmToNext: leg.km }),
      activities: [] as object[],
    };
  });
  const problems = findings
    .filter(({ code, dismissed }) => FINDINGS[code] !== null && !dismissed)
    .slice(0, MAX_FINDINGS_SENT)
    .map((finding) => ({
      problem: FINDINGS[finding.code],
      ...(finding.date && { date: finding.date }),
      ...Object.fromEntries(
        DETAILS.flatMap((field) => {
          const value = (finding as Partial<Record<string, unknown>>)[field];
          return value === undefined ? [] : [[field, typeof value === 'string' ? short(value) : value]];
        }),
      ),
    }));
  const count = trip.stops.reduce((sum, stop) => sum + stop.activities.length, 0);
  const sent = {
    startDate: trip.startDate,
    endDate: trip.endDate,
    nights: nightsBetween(trip.startDate, trip.endDate),
    nightsWithoutTown: trip.unplannedNights,
    activitiesLeftOut: count,
    towns,
    problemsFound: firstThatFit(problems, MAX_FINDINGS_BYTES),
  };

  // The towns always go along. Activities get the room that is left, in the order of the trip.
  const all = trip.stops.flatMap((stop, i) => stop.activities.map((activity) => ({ activity, stop, town: towns[i] })));
  const rows = all.slice(0, MAX_ACTIVITIES_SENT).map(({ activity }, i) => ({
    activity: `a${i + 1}`,
    name: short(activity.name),
    day: activity.dayOffset === null ? null : activity.dayOffset + 1,
  }));
  firstThatFit(rows, MAX_PLAN_BYTES - bytesOf(sent)).forEach((row, i) => {
    const { activity, stop, town } = all[i];
    activities.set(row.activity, { activity, stop });
    town.activities.push(row);
  });
  const unseen = count - activities.size;
  return { sent: { ...sent, activitiesLeftOut: unseen || undefined }, stops, activities, unseen };
}

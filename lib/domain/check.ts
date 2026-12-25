import { addDays, nightsBetween, type DateStr } from './dates';
import { tripDays } from './itinerary';
import { minuteOfDay, openAt, parseOpeningHours } from './openingHours';
import type { LegView, LocalMoment } from './travel';
import type { PlannedActivity, StopView, TripView } from './types';

/** `problem`: it cannot work as planned. `warning`: it may not. `note`: good to know. Worst first. */
export const FINDING_LEVELS = ['problem', 'warning', 'note'] as const;
export type FindingLevel = (typeof FINDING_LEVELS)[number];

/** Where something can be done about it. */
export type FindingPlace =
  | { kind: 'cities' }
  | { kind: 'budget' }
  /** The way from this stop to the next one. */
  | { kind: 'leg'; stopId: string }
  | { kind: 'activity'; id: string }
  | { kind: 'day'; stopId: string; day: number };

/** What was found. The names are as they were then. */
type Details =
  /** Plans and travel of more than 12 hours on a day, and of more than 16. */
  | { code: 'fullDay' | 'overfullDay'; minutes: number }
  /** `name` starts before `other` is over, in the same city or after it in the next one. */
  | { code: 'clash'; name: string; other: string; time: string }
  | { code: 'clashOnTheWay'; name: string; to: string; time: string; other: string; from: string }
  | { code: 'beforeArrival'; name: string; city: string; arrive: LocalMoment }
  | { code: 'afterDeparture'; name: string; city: string; depart: LocalMoment }
  /** With only one time of the way known: in the city it goes to, before leaving `from`. */
  | { code: 'beforeDeparture'; name: string; city: string; from: string; depart: LocalMoment }
  /** And in the city it starts from, after arriving in `to`. */
  | { code: 'afterArrival'; name: string; city: string; to: string; arrive: LocalMoment }
  | { code: 'closed' | 'closesEarly'; name: string; hours: string }
  | { code: 'longLeg'; from: string; to: string; minutes: number; nights: number }
  | { code: 'legTimes'; from: string; to: string }
  | { code: 'unplannedNights'; count: number }
  | { code: 'emptyStop'; city: string }
  | { code: 'emptyDays'; city: string; count: number }
  | { code: 'overTarget'; minor: number; currency: string }
  | { code: 'unpricedActivities'; count: number }
  | { code: 'unpricedTravel'; count: number }
  | { code: 'schengen'; days: number }
  | { code: 'holiday'; name: string; country: string }
  | { code: 'entry'; country: string };

export type Finding = Details & {
  /**
   * Stays the same while it is about the same thing, so that it can be dismissed. A warning
   * about an amount has the amount in it, so that it comes back when that changes.
   */
  key: string;
  level: FindingLevel;
  date: DateStr | null;
  place: FindingPlace | null;
};
export type FindingCode = Finding['code'];

/** What could not be checked for want of information. */
export interface NotChecked {
  /** Activities on a day whose opening hours are unknown or cannot be read, or that are on a public holiday. */
  hours: number;
  /** Activities on a day without a duration. */
  durations: number;
  /** Countries whose public holidays are unknown. */
  holidays: string[];
  /** Countries of which only some public holidays are known. */
  incompleteHolidays: string[];
}

export interface TripCheck {
  findings: (Finding & { dismissed: boolean })[];
  notChecked: NotChecked;
}

export interface Holiday {
  date: DateStr;
  name: string;
}

/** What is known apart from the trip itself. */
export interface CheckFacts {
  /** By the id of the planned activity, as OpenStreetMap writes them. */
  hours: Map<string, string>;
  /** By country code. A country that is missing is unknown. */
  holidays: Map<string, Holiday[]>;
  /** The codes of countries in `holidays` that are known to have more. */
  incompleteHolidays: Set<string>;
}

const DAY_MIN = 24 * 60;
const FULL_DAY_MIN = 12 * 60;
const OVERFULL_DAY_MIN = 16 * 60;
const LONG_LEG_MIN = 6 * 60;
/** Of a night on the way, only what comes after this counts as part of the day. */
const MORNING_MIN = 6 * 60;

/**
 * Countries where days count towards the 90 in 180. Åland belongs to Finland;
 * Monaco, San Marino and the Vatican have no border checks with their
 * neighbours. Cyprus had not joined when this was written, in December 2026.
 */
const SCHENGEN = new Set(
  'AT BE BG HR CZ DK EE FI FR DE GR HU IS IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE CH AX MC SM VA'.split(' '),
);
const SCHENGEN_DAYS = 90;
const SCHENGEN_WINDOW = 180;

/** Looks for what may go wrong on a trip, worst first and then by date. */
export function checkTrip(trip: TripView, facts: CheckFacts): { findings: Finding[]; notChecked: NotChecked } {
  const hours = checkHours(trip, facts);
  const findings = [
    ...fullDays(trip),
    ...clashes(trip),
    ...checkLegs(trip),
    ...hours.findings,
    ...unplanned(trip),
    ...checkBudget(trip),
    ...checkSchengen(trip),
    ...checkHolidays(trip, facts),
    ...entryRules(trip),
  ];
  const known = new Set(facts.holidays.keys());
  return {
    findings: findings.sort(
      (a, b) =>
        FINDING_LEVELS.indexOf(a.level) - FINDING_LEVELS.indexOf(b.level) ||
        (a.date ?? '9999').localeCompare(b.date ?? '9999'),
    ),
    notChecked: {
      hours: hours.unknown,
      durations: onDays(trip).filter(({ activity }) => activity.durationMin === null).length,
      holidays: countriesOf(trip).flatMap(({ countryCode, countryName }) => (known.has(countryCode) ? [] : [countryName])),
      incompleteHolidays: countriesOf(trip).flatMap(({ countryCode, countryName }) =>
        known.has(countryCode) && facts.incompleteHolidays.has(countryCode) ? [countryName] : [],
      ),
    },
  };
}

interface OnDay {
  stop: StopView;
  activity: PlannedActivity;
  day: number;
  date: DateStr;
}

/** Every activity that has a day. */
const onDays = ({ stops }: TripView): OnDay[] =>
  stops.flatMap((stop) =>
    stop.activities.flatMap((activity) => {
      const day = activity.dayOffset;
      return day === null ? [] : [{ stop, activity, day, date: addDays(stop.arrival, day) }];
    }),
  );

/** Each country once, in the order of the route. */
const countriesOf = ({ stops }: TripView) => [...new Map(stops.map(({ city }) => [city.countryCode, city])).values()];

/** The legs between different cities, with their stops. */
const travelOf = ({ legs, stops }: TripView) =>
  legs
    .map((leg, i) => ({ leg, from: stops[i], to: stops[i + 1], isLast: i === legs.length - 1 }))
    .filter(({ from, to }) => from.city.key !== to.city.key);

/** Whether the clocks of two cities are too far apart to compare times. */
const isFarApart = (a: StopView, b: StopView) => Math.abs(a.city.lng - b.city.lng) > 90;

const minutesOf = ({ minutes, estimatedMinutes }: LegView) => minutes ?? estimatedMinutes;

function fullDays(trip: TripView): Finding[] {
  const days = new Map<DateStr, { minutes: number; items: number; place: FindingPlace }>();
  const add = (date: DateStr, minutes: number, place: FindingPlace) => {
    const day = days.get(date);
    if (minutes <= 0) return;
    days.set(date, { minutes: minutes + (day?.minutes ?? 0), items: 1 + (day?.items ?? 0), place: day?.place ?? place });
  };
  for (const { activity, date } of onDays(trip)) {
    const { id, startTime, durationMin } = activity;
    // One that takes days cannot be split between them.
    if (durationMin === null || durationMin > DAY_MIN) continue;
    const today = startTime === null ? durationMin : Math.min(durationMin, DAY_MIN - minuteOfDay(startTime));
    add(date, today, { kind: 'activity', id });
    add(addDays(date, 1), durationMin - today, { kind: 'activity', id });
  }
  for (const { leg, from } of travelOf(trip)) {
    const place: FindingPlace = { kind: 'leg', stopId: from.id };
    const { depart, arrive } = leg;
    const total = minutesOf(leg) ?? 0;
    const start = depart?.date ?? from.departure;
    const first = depart ? Math.min(total, DAY_MIN - minuteOfDay(depart.time)) : Math.min(total, DAY_MIN);
    // West across the date line, the clock there can still show an earlier day.
    const overnight = depart && arrive && arrive.date > depart.date;
    const sameDay = depart && arrive && !overnight;
    add(start, sameDay ? total : first, place);
    if (overnight) add(arrive.date, Math.min(total - first, Math.max(0, minuteOfDay(arrive.time) - MORNING_MIN)), place);
  }
  return [...days].flatMap(([date, { minutes, items, place }]): Finding[] => {
    if (minutes <= FULL_DAY_MIN) return [];
    // One long journey is hard, but nothing is in its way.
    const isOver = minutes > OVERFULL_DAY_MIN && items > 1;
    const code = isOver ? 'overfullDay' : 'fullDay';
    return [{ code, key: `${code}:${date}`, level: isOver ? 'problem' : 'warning', date, place, minutes }];
  });
}

/** From the first midnight of the trip, on the clocks of the place. */
const momentOf = (trip: TripView, date: DateStr, time: string) =>
  nightsBetween(trip.startDate, date) * DAY_MIN + minuteOfDay(time);

/** The activities of a stop that have a time, in order. An unknown duration counts as none. */
function timedAt(trip: TripView, stop: StopView) {
  return stop.activities
    .flatMap((activity) => {
      const { dayOffset, startTime, durationMin } = activity;
      if (dayOffset === null || startTime === null) return [];
      const date = addDays(stop.arrival, dayOffset);
      const start = momentOf(trip, date, startTime);
      return [{ activity, date, time: startTime, start, end: start + (durationMin ?? 0) }];
    })
    .sort((a, b) => a.start - b.start);
}

function clashes(trip: TripView): Finding[] {
  const inCities = trip.stops.flatMap((stop) => {
    const timed = timedAt(trip, stop);
    // With the one before it that takes longest, so that a busy day does not give a finding for every pair.
    let last = timed[0];
    return timed.slice(1).flatMap((next): Finding[] => {
      const other = last;
      if (next.end >= last.end) last = next;
      if (next.start >= other.end && next.start !== other.start) return [];
      return [{
        code: 'clash',
        key: `clash:${other.activity.id}:${next.activity.id}`,
        level: 'problem',
        date: next.date,
        place: { kind: 'activity', id: next.activity.id },
        name: next.activity.name,
        other: other.activity.name,
        time: next.time,
      }];
    });
  });
  // Between two cities, times are only compared if the clocks are not too far apart, and
  // if the times of travel do not say more already.
  const onTheWay = trip.legs.flatMap(({ depart, arrive }, i): Finding[] => {
    const [from, to] = [trip.stops[i], trip.stops[i + 1]];
    if (depart || arrive || isFarApart(from, to)) return [];
    const [next] = timedAt(trip, to);
    const last = timedAt(trip, from).reduce<ReturnType<typeof timedAt>[number] | undefined>(
      (latest, each) => (latest && latest.end >= each.end ? latest : each),
      undefined,
    );
    if (!next || !last || next.start >= last.end) return [];
    return [{
      code: 'clashOnTheWay',
      key: `clash:${last.activity.id}:${next.activity.id}`,
      level: 'problem',
      date: next.date,
      place: { kind: 'activity', id: next.activity.id },
      name: next.activity.name,
      to: to.city.name,
      time: next.time,
      other: last.activity.name,
      from: from.city.name,
    }];
  });
  return [...inCities, ...onTheWay];
}

function checkLegs(trip: TripView): Finding[] {
  return travelOf(trip).flatMap(({ leg, from, to, isLast }) => {
    const { depart, arrive } = leg;
    const place: FindingPlace = { kind: 'leg', stopId: from.id };
    const names = { from: from.city.name, to: to.city.name };
    const findings: Finding[] = [];
    if (depart) {
      const end = momentOf(trip, depart.date, depart.time);
      for (const activity of tooEarlyOrLate(trip, from, (start, date, minutes) => (start === null ? date > depart.date : start + minutes > end))) {
        findings.push({ ...activity, code: 'afterDeparture', key: `afterDeparture:${activity.id}`, city: from.city.name, depart });
      }
    }
    if (arrive) {
      const begin = momentOf(trip, arrive.date, arrive.time);
      for (const activity of tooEarlyOrLate(trip, to, (start, date) => (start === null ? date < arrive.date : start < begin))) {
        findings.push({ ...activity, code: 'beforeArrival', key: `beforeArrival:${activity.id}`, city: to.city.name, arrive });
      }
    }
    // With both times, the two above say all there is to say.
    if (depart && !arrive && !isFarApart(from, to)) {
      const end = momentOf(trip, depart.date, depart.time);
      for (const activity of tooEarlyOrLate(trip, to, (start, date) => (start === null ? date < depart.date : start < end))) {
        findings.push({ ...activity, code: 'beforeDeparture', key: `beforeDeparture:${activity.id}`, city: to.city.name, from: from.city.name, depart });
      }
    }
    if (arrive && !depart && !isFarApart(from, to)) {
      const begin = momentOf(trip, arrive.date, arrive.time);
      for (const activity of tooEarlyOrLate(trip, from, (start, date, minutes) => (start === null ? date > arrive.date : start + minutes > begin))) {
        findings.push({ ...activity, code: 'afterArrival', key: `afterArrival:${activity.id}`, city: from.city.name, to: to.city.name, arrive });
      }
    }
    if (!depart || !arrive) {
      findings.push({ code: 'legTimes', key: `legTimes:${from.id}:${to.id}`, level: 'note', date: from.departure, place, ...names });
    }
    const minutes = minutesOf(leg);
    // A last stop without nights or plans is the way home.
    const isEnd = isLast && to.nights === 0 && to.activities.length === 0;
    if (minutes !== null && minutes > LONG_LEG_MIN && to.nights <= 1 && !isEnd) {
      const key = `longLeg:${from.id}:${to.id}`;
      findings.push({ code: 'longLeg', key, level: 'warning', date: depart?.date ?? from.departure, place, ...names, minutes, nights: to.nights });
    }
    return findings;
  });
}

/** What the findings about activities of a stop have in common, for those that `isWrong` is true for. */
function tooEarlyOrLate(
  trip: TripView,
  stop: StopView,
  isWrong: (start: number | null, date: DateStr, minutes: number) => boolean,
) {
  return stop.activities.flatMap(({ id, name, dayOffset, startTime, durationMin }) => {
    if (dayOffset === null) return [];
    const date = addDays(stop.arrival, dayOffset);
    const start = startTime === null ? null : momentOf(trip, date, startTime);
    if (!isWrong(start, date, durationMin ?? 0)) return [];
    return [{ id, name, level: 'problem' as const, date, place: { kind: 'activity' as const, id } }];
  });
}

function checkHours(trip: TripView, { hours, holidays }: CheckFacts): { findings: Finding[]; unknown: number } {
  let unknown = 0;
  const findings = onDays(trip).flatMap(({ stop, activity, date }): Finding[] => {
    const { id, name, startTime, durationMin } = activity;
    const text = hours.get(id);
    const known = text === undefined ? null : parseOpeningHours(text);
    const isHoliday = holidays.get(stop.city.countryCode)?.some((holiday) => holiday.date === date);
    if (text === undefined || known === null || isHoliday) {
      unknown += 1;
      return [];
    }
    const code = openAt(known, date, startTime, durationMin);
    if (code === 'open') return [];
    const key = `${code}:${id}:${date}:${startTime ?? ''}`;
    return [{ code, key, level: code === 'closed' ? 'problem' : 'warning', date, place: { kind: 'activity', id }, name, hours: text }];
  });
  return { findings, unknown };
}

/** All dates of an activity that takes days. Only the first of one that just goes on after midnight. */
function datesOf({ startTime, durationMin }: PlannedActivity, date: DateStr): DateStr[] {
  if (durationMin === null || durationMin <= DAY_MIN) return [date];
  const end = (startTime === null ? 0 : minuteOfDay(startTime)) + durationMin;
  return Array.from({ length: Math.ceil(end / DAY_MIN) }, (_, i) => addDays(date, i));
}

function unplanned(trip: TripView): Finding[] {
  const { stops, startDate, endDate, unplannedNights } = trip;
  const findings: Finding[] = [];
  if (unplannedNights > 0) {
    const date = addDays(endDate, -unplannedNights);
    findings.push({ code: 'unplannedNights', key: `unplannedNights:${unplannedNights}`, level: 'warning', date, place: { kind: 'cities' }, count: unplannedNights });
  }
  stops.forEach(({ id, nights, activities, arrival, city }, i) => {
    // The first and the last can stand for home.
    if (nights === 0 && activities.length === 0 && i > 0 && i < stops.length - 1) {
      findings.push({ code: 'emptyStop', key: `emptyStop:${id}`, level: 'warning', date: arrival, place: { kind: 'day', stopId: id, day: 0 }, city: city.name });
    }
  });
  // Days of travel are often left free, and so are the first and the last.
  const planned = new Set(onDays(trip).flatMap(({ activity, date }) => datesOf(activity, date)));
  const free = new Map<string, number[]>();
  for (const { date, stops: here } of tripDays(startDate, endDate, stops)) {
    const stop = stops.find(({ id }) => id === here[0]?.id);
    if (!stop || here.length > 1 || date === startDate || date === endDate) continue;
    const day = here[0].dayOffset;
    if (!planned.has(date)) free.set(stop.id, [...(free.get(stop.id) ?? []), day]);
  }
  for (const { id, city, arrival } of stops) {
    const days = free.get(id);
    if (!days) continue;
    const place: FindingPlace = { kind: 'day', stopId: id, day: days[0] };
    findings.push({ code: 'emptyDays', key: `emptyDays:${id}`, level: 'note', date: addDays(arrival, days[0]), place, city: city.name, count: days.length });
  }
  return findings;
}

function checkBudget(trip: TripView): Finding[] {
  const { remainingMinor, unpricedActivities } = trip.budget;
  const common = { date: null, place: { kind: 'budget' } } as const;
  const findings: Finding[] = [];
  if (remainingMinor !== null && remainingMinor < 0) {
    const [minor, currency] = [-remainingMinor, trip.currency];
    findings.push({ ...common, code: 'overTarget', key: `overTarget:${currency}:${minor}`, level: 'warning', minor, currency });
  }
  if (unpricedActivities > 0) {
    findings.push({ ...common, code: 'unpricedActivities', key: 'unpricedActivities', level: 'note', count: unpricedActivities });
  }
  const unpriced = travelOf(trip).filter(({ leg }) => leg.costMinor === null);
  if (unpriced.length > 0) {
    const place: FindingPlace = { kind: 'leg', stopId: unpriced[0].from.id };
    findings.push({ code: 'unpricedTravel', key: 'unpricedTravel', level: 'note', date: null, place, count: unpriced.length });
  }
  return findings;
}

/** Days of arrival and departure count too. At the border the times of travel say which days those are, if they are known. */
function checkSchengen({ startDate, endDate, stops, legs }: TripView): Finding[] {
  const isIn = (stop: StopView | undefined) => stop !== undefined && SCHENGEN.has(stop.city.countryCode);
  const stays = stops.flatMap((stop, i) => {
    if (!isIn(stop)) return [];
    const from = (!isIn(stops[i - 1]) && legs[i - 1]?.arrive?.date) || stop.arrival;
    const to = (!isIn(stops[i + 1]) && legs[i]?.depart?.date) || stop.departure;
    return [{ from, to }];
  });
  const days = tripDays(startDate, endDate, stops).map(({ date }) => stays.some(({ from, to }) => from <= date && date <= to));
  let [now, most] = [0, 0];
  days.forEach((isInside, i) => {
    now += Number(isInside) - Number(days[i - SCHENGEN_WINDOW] ?? false);
    most = Math.max(most, now);
  });
  if (most <= SCHENGEN_DAYS) return [];
  return [{ code: 'schengen', key: `schengen:${most}`, level: 'warning', date: null, place: { kind: 'cities' }, days: most }];
}

function checkHolidays(trip: TripView, { holidays }: CheckFacts): Finding[] {
  const found = new Map<string, Finding>();
  for (const { id, arrival, departure, city } of trip.stops) {
    for (const { date, name } of holidays.get(city.countryCode) ?? []) {
      const key = `holiday:${city.countryCode}:${date}`;
      // Two stops of a country share the day of travel.
      if (date < arrival || date > departure || found.has(key)) continue;
      const place: FindingPlace = { kind: 'day', stopId: id, day: nightsBetween(arrival, date) };
      found.set(key, { code: 'holiday', key, level: 'note', date, place, name, country: city.countryName });
    }
  }
  return [...found.values()];
}

/** Nothing is known about these. It only reminds people to look. */
const entryRules = (trip: TripView): Finding[] =>
  countriesOf(trip).map(({ countryCode, countryName }) => ({
    code: 'entry', key: `entry:${countryCode}`, level: 'note', date: null, place: null, country: countryName,
  }));

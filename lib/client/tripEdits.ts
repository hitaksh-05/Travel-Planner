import { createTranslator } from 'next-intl';
import { addDays } from '@/lib/domain/dates';
import { estimateMinutes, legsBetween, type LegView, type LocalMoment, type TravelMode } from '@/lib/domain/travel';
import { layoutStops, sortDay, unplannedNights } from '@/lib/domain/itinerary';
import type { PlannedActivity, StopView, TripView } from '@/lib/domain/types';
import en from '@/messages/en.json';
import type { TripEdit } from './editQueue';
import { formatDate, formatMoney } from './format';

// Every change that a traveller can make to the route, its activities and who sees them: what
// to send, how to say it, and what the trip looks like until the server answers.
// Amounts are the exception. They follow with the answer.

const t = createTranslator({ locale: 'en', messages: en, namespace: 'tripEdit' });
const modeName = createTranslator({ locale: 'en', messages: en, namespace: 'trip.leg' });

type Fields = Record<string, unknown>;

/** `currency` is the one that amounts were typed in, here and below. */
export function changeDetails(changes: Fields, currency?: string): TripEdit {
  const { title, note, coverUrl, targetMinor } = changes;
  const typed = texts(title, amount(targetMinor, currency), note, coverUrl);
  return { method: 'PATCH', path: '', body: changes, text: t('details'), typed, currency };
}

export function addStop(city: { key: string; name: string }, nights: number): TripEdit {
  return { method: 'POST', path: '/stops', body: { cityKey: city.key, nights }, text: t('addStop', { city: city.name }) };
}

export function setNights({ id, city }: StopView, nights: number): TripEdit {
  return {
    method: 'PATCH',
    path: `/stops/${id}`,
    body: { nights },
    text: t('nights', { city: city.name, count: nights }),
    preview: (trip) => withStops(trip, trip.stops.map((stop) => (stop.id === id ? withNights(stop, nights) : stop))),
  };
}

/** `to` is its new place in the route, from 0. */
export function moveStop({ stops }: TripView, id: string, to: number): TripEdit {
  const moved = stops.find((stop) => stop.id === id)!;
  const stopIds = stops.flatMap((stop) => (stop === moved ? [] : [stop.id])).toSpliced(to, 0, id);
  return {
    method: 'PUT',
    path: '/stops/order',
    body: { stopIds },
    text: t('moveStop', { city: moved.city.name, number: to + 1 }),
    preview: (trip) => withStops(trip, inOrder(trip.stops, stopIds)),
  };
}

export function removeStop({ id, city }: StopView): TripEdit {
  return {
    method: 'DELETE',
    path: `/stops/${id}`,
    body: {},
    text: t('removeStop', { city: city.name }),
    preview: (trip) => withStops(trip, trip.stops.filter((stop) => stop.id !== id)),
  };
}

/** Its two cities by name, for texts. */
export function legNames({ stops }: Pick<TripView, 'stops'>, { fromStopId, toStopId }: LegView): { from: string; to: string } {
  const nameOf = (id: string) => stops.find((stop) => stop.id === id)?.city.name ?? '';
  return { from: nameOf(fromStopId), to: nameOf(toStopId) };
}

const legEdit = ({ fromStopId, toStopId }: LegView, changes: Fields) => ({
  method: 'PUT' as const,
  path: '/legs',
  target: `${fromStopId}:${toStopId}`,
  body: { fromStopId, toStopId, ...changes },
});

export function setLegMode(trip: TripView, leg: LegView, mode: TravelMode): TripEdit {
  const isIt = (each: LegView) => each.fromStopId === leg.fromStopId && each.toStopId === leg.toStopId;
  return {
    ...legEdit(leg, { mode }),
    text: t('legMode', { ...legNames(trip, leg), mode: modeName(`modes.${mode}`) }),
    preview: (now) => ({
      ...now,
      legs: now.legs.map((each) => (isIt(each) ? { ...each, mode, estimatedMinutes: estimateMinutes(each.km, mode) } : each)),
    }),
  };
}

/** What the traveller knows of a leg. What is left out stays, and null takes it away. */
export type LegDetails = Partial<Pick<LegView, 'depart' | 'arrive' | 'costMinor'>>;

export function changeLeg(trip: TripView, leg: LegView, changes: LegDetails, currency: string): TripEdit {
  const { depart, arrive, costMinor } = changes;
  const inWords = (moment?: LocalMoment | null) => moment && `${formatDate(moment.date, 'date')}, ${moment.time}`;
  return {
    ...legEdit(leg, changes),
    text: t('legDetails', legNames(trip, leg)),
    typed: texts(inWords(depart), inWords(arrive), amount(costMinor, currency)),
    currency,
  };
}

/** `body` has either the `activityKey` of a listed activity or the traveller's own details. */
export function addActivity({ id, city }: StopView, name: string, body: Fields, currency?: string): TripEdit {
  return {
    method: 'POST',
    path: `/stops/${id}/activities`,
    body,
    text: t('addActivity', { name, city: city.name }),
    typed: texts(amount(body.costMinor, currency), body.note),
    currency,
  };
}

/** For its details. The answer shows them, because the form is open until then. */
export function changeActivity({ id, name }: PlannedActivity, changes: Fields, currency?: string): TripEdit {
  return {
    method: 'PATCH',
    path: `/activities/${id}`,
    body: changes,
    text: t('changeActivity', { name }),
    typed: texts(changes.name, amount(changes.costMinor, currency), changes.note),
    currency,
  };
}

/** It keeps its time. Without one it goes to the end of the day. */
export function moveToDay(stop: StopView, { id, name }: PlannedActivity, dayOffset: number | null): TripEdit {
  return {
    method: 'PATCH',
    path: `/activities/${id}`,
    body: { dayOffset },
    text: dayOffset === null ? t('unschedule', { name }) : t('moveActivity', { name, date: formatDate(addDays(stop.arrival, dayOffset), 'day') }),
    preview: (trip) =>
      withActivities(trip, stop.id, (activities) =>
        activities.map((each) => (each.id === id && each.dayOffset !== dayOffset ? atEnd({ ...each, dayOffset }) : each)),
      ),
  };
}

export function removeActivity({ id, name }: PlannedActivity): TripEdit {
  return {
    method: 'DELETE',
    path: `/activities/${id}`,
    body: {},
    text: t('removeActivity', { name }),
    preview: (trip) =>
      trip.stops.reduce((shown, stop) => withActivities(shown, stop.id, (all) => all.filter((each) => each.id !== id)), trip),
  };
}

/** One place up or down, or null if there is none or its time decides. */
export function moveStep(stop: StopView, { id, dayOffset }: PlannedActivity, step: -1 | 1): TripEdit | null {
  const ids = movable(ofDay(stop, dayOffset)).map((each) => each.id);
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  return order(stop, dayOffset, ids.toSpliced(from, 1).toSpliced(to, 0, id));
}

/** The place of a whole day in a drag, beside the ids of activities. */
export const dayPlace = (dayOffset: number | null) => `day:${dayOffset ?? 'none'}`;

/** What to do when an activity is dropped on another one, or on a day. Empty when nothing changes. */
export function dropActivity(stop: StopView, id: string, over: string): TripEdit[] {
  const dragged = stop.activities.find((each) => each.id === id);
  const target = stop.activities.find((each) => each.id === over);
  const day = target ? target.dayOffset : dayAt(stop, over);
  if (!dragged || day === undefined || id === over) return [];

  const sameDay = day === dragged.dayOffset;
  const list = ofDay(stop, day);
  const others = list.filter((each) => each !== dragged);
  // Within a day it takes the place of the other one. From elsewhere it goes before it.
  const place = target ? list.indexOf(target) : others.length;
  const wanted = movable(others.toSpliced(place, 0, { ...dragged, dayOffset: day })).map((each) => each.id);
  const usual = movable(sameDay ? list : [...others, { ...dragged, dayOffset: day }]).map((each) => each.id);

  const edits = sameDay ? [] : [moveToDay(stop, dragged, day)];
  if (wanted.join() !== usual.join()) edits.push(order(stop, day, wanted));
  return edits;
}

function dayAt({ nights }: StopView, place: string): number | null | undefined {
  return [null, ...Array.from({ length: nights + 1 }, (_, day) => day)].find((day) => dayPlace(day) === place);
}

function order(stop: StopView, dayOffset: number | null, activityIds: string[]): TripEdit {
  return {
    method: 'PUT',
    path: `/stops/${stop.id}/activity-order`,
    target: dayPlace(dayOffset),
    body: { dayOffset, activityIds },
    text: t('orderActivities', { city: stop.city.name }),
    preview: (trip) =>
      withActivities(trip, stop.id, (activities) =>
        activities.map((each) => (activityIds.includes(each.id) ? { ...each, position: activityIds.indexOf(each.id) } : each)),
      ),
  };
}

/** Those of a day, or without one, in the order that the trip has them. */
export const ofDay = ({ activities }: StopView, dayOffset: number | null) =>
  activities.filter((activity) => activity.dayOffset === dayOffset);

/** Those that the traveller puts in order. On a day, the others go by their time. */
const movable = (activities: PlannedActivity[]) =>
  activities.filter(({ dayOffset, startTime }) => dayOffset === null || startTime === null);

/** `finding` is its text. What was found is loaded again with the answer. */
export function dismissFinding(key: string, finding: string, dismissed: boolean): TripEdit {
  return {
    method: 'PUT',
    path: '/check/dismissed',
    target: key,
    body: { key, dismissed },
    text: t(dismissed ? 'dismissFinding' : 'restoreFinding', { finding }),
  };
}

/** No preview for these two: the page must never say that a link works, or stopped working, before it does. */
export const publish = (): TripEdit => ({ method: 'POST', path: '/publish', body: {}, text: t('publish') });
export const unpublish = (): TripEdit => ({ method: 'POST', path: '/unpublish', body: {}, text: t('unpublish') });

function withStops(trip: TripView, stops: StopView[]): TripView {
  const dates = layoutStops(trip.startDate, stops);
  return {
    ...trip,
    stops: stops.map((stop, i) => ({ ...stop, arrival: dates[i].arrival, departure: dates[i].departure })),
    legs: legsBetween(stops, trip.legs),
    unplannedNights: unplannedNights(trip.startDate, trip.endDate, stops),
  };
}

function withNights(stop: StopView, nights: number): StopView {
  const activities = stop.activities.map((each) =>
    each.dayOffset !== null && each.dayOffset > nights ? atEnd({ ...each, dayOffset: null }) : each,
  );
  return { ...stop, nights, activities: sorted(activities) };
}

function withActivities(trip: TripView, stopId: string, change: (activities: PlannedActivity[]) => PlannedActivity[]): TripView {
  const stops = trip.stops.map((stop) => (stop.id === stopId ? { ...stop, activities: sorted(change(stop.activities)) } : stop));
  return { ...trip, stops };
}

/** Behind any that the server has placed. */
const atEnd = (activity: PlannedActivity): PlannedActivity => ({ ...activity, position: Number.MAX_SAFE_INTEGER });

/** As the server orders them. */
function sorted(activities: PlannedActivity[]): PlannedActivity[] {
  const days = [...new Set(activities.map(({ dayOffset }) => dayOffset))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  return days.flatMap((day) => {
    const list = activities.filter(({ dayOffset }) => dayOffset === day);
    return day === null ? list.sort((a, b) => a.position - b.position) : sortDay(list);
  });
}

const inOrder = (stops: StopView[], ids: string[]) => stops.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

const amount = (minor: unknown, currency?: string) => (typeof minor === 'number' && minor > 0 && currency ? formatMoney(minor, currency) : '');

const texts = (...values: unknown[]) => values.filter((value): value is string => typeof value === 'string' && value.trim() !== '');

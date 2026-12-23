import { describe, expect, it } from 'vitest';
import type { TripView } from '@/lib/domain/types';
import { testActivity, testTrip } from './testTrip';
import type { TripEdit } from './editQueue';
import {
  addActivity, changeActivity, changeDetails, dropActivity, moveStep, moveStop, moveToDay, removeActivity, removeStop, setNights,
} from './tripEdits';

const activities = [
  testActivity('early', 'Early', { startTime: '08:00', position: 5 }),
  testActivity('late', 'Late', { startTime: '20:00', position: 0 }),
  testActivity('a', 'A', { position: 1 }),
  testActivity('b', 'B', { position: 2 }),
  testActivity('c', 'C', { position: 3 }),
  testActivity('d', 'D', { dayOffset: 2, position: 0 }),
  testActivity('timed', 'Timed', { dayOffset: null, startTime: '09:00', position: 0 }),
  testActivity('x', 'X', { dayOffset: null, position: 1 }),
];
const trip = testTrip([['paris', 'Paris', 3], ['rome', 'Rome', 4, activities], ['paris2', 'Paris', 1]]);
const rome = trip.stops[1];
const after = (edits: TripEdit | TripEdit[], from: TripView = trip) =>
  [edits].flat().reduce((shown, edit) => edit.preview!(shown), from);
const order = (view: TripView, dayOffset: number | null) =>
  view.stops.find(({ id }) => id === 's-rome')!.activities.filter((each) => each.dayOffset === dayOffset).map(({ id }) => id);

describe('the route', () => {
  it('defect 7: all dates follow the order', () => {
    const edit = moveStop(trip, 's-rome', 0);
    expect(edit).toMatchObject({ method: 'PUT', path: '/stops/order', body: { stopIds: ['s-rome', 's-paris', 's-paris2'] } });
    expect(after(edit).stops.map(({ id, arrival, departure }) => [id, arrival, departure])).toEqual([
      ['s-rome', '2027-03-01', '2027-03-05'],
      ['s-paris', '2027-03-05', '2027-03-08'],
      ['s-paris2', '2027-03-08', '2027-03-09'],
    ]);
  });

  it('defect 7: dates follow the nights, and activities of lost days lose their day', () => {
    const shown = after(setNights(rome, 1));
    expect(shown.stops.map(({ arrival }) => arrival)).toEqual(['2027-03-01', '2027-03-04', '2027-03-05']);
    expect(shown.unplannedNights).toBe(4);
    expect(order(shown, null)).toEqual(['timed', 'x', 'd']);
  });

  it('can be shown twice with the same result', () => {
    for (const edit of [moveStop(trip, 's-rome', 0), setNights(rome, 1), removeStop(rome), moveToDay(rome, activities[2], 2)]) {
      const once = after(edit);
      expect(after(edit, once).stops.map((stop) => [stop.id, stop.arrival, stop.activities.map(({ id }) => id)])).toEqual(
        once.stops.map((stop) => [stop.id, stop.arrival, stop.activities.map(({ id }) => id)]),
      );
    }
  });

  it('removes a stop', () => {
    expect(after(removeStop(rome)).stops.map(({ id }) => id)).toEqual(['s-paris', 's-paris2']);
    expect(removeStop(rome)).toMatchObject({ method: 'DELETE', path: '/stops/s-rome' });
  });
});

describe('activities', () => {
  it('moves one to a day: by its time, or to the end', () => {
    expect(moveToDay(rome, activities[2], null)).toMatchObject({ method: 'PATCH', path: '/activities/a', body: { dayOffset: null } });
    expect(order(after(moveToDay(rome, activities[2], null)), null)).toEqual(['timed', 'x', 'a']);
    expect(order(after(moveToDay(rome, activities[6], 0)), 0)).toEqual(['early', 'timed', 'late', 'a', 'b', 'c']);
  });

  it('steps up and down only among those without a time', () => {
    expect(moveStep(rome, activities[2], -1)).toBeNull();
    expect(moveStep(rome, activities[4], 1)).toBeNull();
    expect(moveStep(rome, activities[0], 1)).toBeNull();
    expect(moveStep(rome, activities[2], 1)).toMatchObject({
      method: 'PUT', path: '/stops/s-rome/activity-order', body: { dayOffset: 0, activityIds: ['b', 'a', 'c'] },
    });
    expect(order(after(moveStep(rome, activities[2], 1)!), 0)).toEqual(['early', 'late', 'b', 'a', 'c']);
  });

  it('without a day, those with a time can be stepped too', () => {
    expect(moveStep(rome, activities[6], 1)?.body).toEqual({ dayOffset: null, activityIds: ['x', 'timed'] });
  });

  it.each([
    ['onto a later one of the same day', 'a', 'c', 0, ['early', 'late', 'b', 'c', 'a']],
    ['onto an earlier one', 'c', 'a', 0, ['early', 'late', 'c', 'a', 'b']],
    ['above the timed ones: first of the others', 'c', 'early', 0, ['early', 'late', 'c', 'a', 'b']],
    ['onto its own day', 'a', 'day:0', 0, ['early', 'late', 'b', 'c', 'a']],
    ['onto one of another day', 'x', 'b', 0, ['early', 'late', 'a', 'x', 'b', 'c']],
    ['onto another day', 'a', 'day:3', 3, ['a']],
    ['onto the list without days', 'a', 'x', null, ['timed', 'a', 'x']],
    ['with a time, onto one of another day: by its time', 'timed', 'c', 0, ['early', 'timed', 'late', 'a', 'b', 'c']],
  ])('drops %s', (_, id, over, day, expected) => {
    expect(order(after(dropActivity(rome, id, over)), day)).toEqual(expected);
  });

  it.each([['a', 'a'], ['early', 'b'], ['early', 'day:0'], ['c', 'day:0'], ['gone', 'a'], ['a', 'gone']])('sends nothing for %s on %s', (id, over) => {
    expect(dropActivity(rome, id, over)).toEqual([]);
  });

  it('puts whatever is typed into words', () => {
    expect(changeActivity(activities[2], { note: 'Bring water', costMinor: 5 })).toMatchObject({ text: 'Changes to “A”', typed: ['Bring water'] });
    expect(addActivity(rome, 'Picnic', { name: 'Picnic', dayOffset: 0, note: 'In the park' })).toMatchObject({
      path: '/stops/s-rome/activities', text: 'Add “Picnic” to Rome', typed: ['In the park'],
    });
    expect(changeDetails({ title: 'New', coverUrl: null }).typed).toEqual(['New']);
  });

  it('removes one', () => {
    expect(order(after(removeActivity(activities[2])), 0)).toEqual(['early', 'late', 'b', 'c']);
  });
});

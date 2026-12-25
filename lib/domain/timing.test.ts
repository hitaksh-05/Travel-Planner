import { describe, expect, it } from 'vitest';
import { todayLocal } from './dates';
import { byRelevance, startingDates, timingOf } from './timing';

const trip = (startDate: string, endDate: string) => ({ startDate, endDate });

describe('timingOf', () => {
  it.each([
    ['2027-03-02', '2027-03-09', 'upcoming'],
    ['2027-03-01', '2027-03-09', 'ongoing'],
    ['2027-02-20', '2027-03-01', 'ongoing'],
    ['2027-03-01', '2027-03-01', 'ongoing'],
    ['2027-02-20', '2027-02-28', 'past'],
  ])('%s to %s, seen on 1 March, is %s', (start, end, timing) => {
    expect(timingOf(trip(start, end), '2027-03-01')).toBe(timing);
  });

  it.each([
    // In both places the date in UTC is a different one.
    ['America/Los_Angeles', '2027-03-02T07:30:00Z', '2027-03-01'],
    ['Pacific/Auckland', '2027-02-28T11:01:00Z', '2027-03-01'],
  ])('follows the calendar in %s near midnight', (zone, now, today) => {
    expect(todayLocal(new Date(now), zone)).toBe(today);
    const ending = trip('2027-02-20', '2027-03-01');
    expect(timingOf(ending, todayLocal(new Date(now), zone))).not.toBe('past');
  });
});

it('byRelevance puts current and coming trips first, then past ones with the latest first', () => {
  const trips = [
    trip('2026-01-01', '2026-01-05'),
    trip('2027-02-01', '2027-02-05'),
    trip('2027-02-25', '2027-03-05'),
    trip('2027-04-01', '2027-04-05'),
  ];
  expect(byRelevance(trips, '2027-03-01').map(({ startDate }) => startDate)).toEqual([
    '2027-02-25',
    '2027-04-01',
    '2027-02-01',
    '2026-01-01',
  ]);
});

it('startingDates are 30 days ahead for 7 nights, also across a leap day', () => {
  expect(startingDates('2028-02-01')).toEqual({ startDate: '2028-03-02', endDate: '2028-03-09' });
});

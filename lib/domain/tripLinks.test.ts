import { describe, expect, it } from 'vitest';
import { pickDate, readTripStart, tripLink } from './tripLinks';

describe('a link to a new trip', () => {
  it('carries what was chosen, and leaves out the rest', () => {
    expect(tripLink({ city: 'rome', start: '2031-05-01', end: '2031-05-07', budget: '2500' })).toBe(
      '/trips/new?city=rome&start=2031-05-01&end=2031-05-07&budget=2500',
    );
    expect(tripLink({ city: '', start: '', end: '', budget: ' ' })).toBe('/trips/new');
  });

  it('is read back', () => {
    const link = tripLink({ city: 'rome', start: '2031-05-01', end: '2031-05-07', budget: '2,500.50' });
    expect(readTripStart(new URL(link, 'https://x.invalid').searchParams)).toEqual({
      startDate: '2031-05-01',
      endDate: '2031-05-07',
      target: '2,500.50',
    });
  });

  it('gives an end a week after a start that has none', () => {
    expect(readTripStart(new URLSearchParams('start=2031-05-01'))).toEqual({ startDate: '2031-05-01', endDate: '2031-05-08' });
  });

  it.each([
    'start=2031-02-30&end=2031-03-04',
    'end=2031-05-07',
    'budget=lots',
    'budget=-5',
    `budget=${'9'.repeat(30)}`,
  ])('ignores %s', (query) => expect(readTripStart(new URLSearchParams(query))).toEqual({}));

  it.each(['₹50000', '€2000', '50,000', '50k', '₹ 1,20,000', '2000 CHF'])('passes on %s for the form to read or refuse', (budget) => {
    expect(readTripStart(new URLSearchParams({ budget }))).toEqual({ target: budget });
  });

  it('does not take an end before the start', () => {
    expect(readTripStart(new URLSearchParams('start=2031-05-09&end=2031-05-01'))).toEqual({
      startDate: '2031-05-09',
      endDate: '2031-05-16',
    });
  });
});

describe('choosing dates in the calendar', () => {
  const none = { start: '', end: '' };
  it('takes the start first and the end second', () => {
    const first = pickDate(none, '2031-05-01');
    expect(first).toEqual({ start: '2031-05-01', end: '' });
    expect(pickDate(first, '2031-05-07')).toEqual({ start: '2031-05-01', end: '2031-05-07' });
  });
  it('allows a trip that starts and ends on one day', () => {
    expect(pickDate({ start: '2031-05-01', end: '' }, '2031-05-01')).toEqual({ start: '2031-05-01', end: '2031-05-01' });
  });
  it('starts again on an earlier day, and once both are chosen', () => {
    expect(pickDate({ start: '2031-05-09', end: '' }, '2031-05-01')).toEqual({ start: '2031-05-01', end: '' });
    expect(pickDate({ start: '2031-05-01', end: '2031-05-07' }, '2031-05-03')).toEqual({ start: '2031-05-03', end: '' });
  });
});

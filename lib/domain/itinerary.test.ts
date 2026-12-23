import { describe, expect, it } from 'vitest';
import { layoutStops, sortDay, trimToNights, tripDays, unplannedNights } from './itinerary';

const s = [{ id: 'paris', nights: 3 }, { id: 'rome', nights: 4 }];

describe('layoutStops', () => {
  it('gives each city its own dates from the nights before it', () => {
    expect(layoutStops('2027-03-01', s)).toEqual([
      { id: 'paris', arrival: '2027-03-01', departure: '2027-03-04' },
      { id: 'rome', arrival: '2027-03-04', departure: '2027-03-08' },
    ]);
  });

  it('defect 7: dates follow the route order', () => {
    expect(layoutStops('2027-03-01', [...s].reverse())[1].arrival).toBe('2027-03-05');
  });

  it('keeps separate spans for the same city twice', () => {
    const twice = [{ id: 'paris-1', nights: 2 }, { id: 'rome', nights: 1 }, { id: 'paris-2', nights: 2 }];
    expect(layoutStops('2027-03-01', twice).map((x) => [x.arrival, x.departure])).toEqual([
      ['2027-03-01', '2027-03-03'],
      ['2027-03-03', '2027-03-04'],
      ['2027-03-04', '2027-03-06'],
    ]);
  });
});

describe('unplannedNights', () => {
  it('counts nights still to plan, negative when over', () => {
    expect(unplannedNights('2027-03-01', '2027-03-10', s)).toBe(2);
    expect(unplannedNights('2027-03-01', '2027-03-06', s)).toBe(-2);
    expect(unplannedNights('2027-03-01', '2027-03-01', [])).toBe(0);
  });
});

describe('tripDays', () => {
  it('lists every date, with both cities on a travel day and none on unplanned days', () => {
    const days = tripDays('2027-03-01', '2027-03-10', s);
    expect(days).toHaveLength(10);
    expect(days[0]).toEqual({ date: '2027-03-01', stops: [{ id: 'paris', dayOffset: 0 }] });
    expect(days[3].stops).toEqual([{ id: 'paris', dayOffset: 3 }, { id: 'rome', dayOffset: 0 }]);
    expect(days[9]).toEqual({ date: '2027-03-10', stops: [] });
  });

  it('shows a 0-night stop on one day', () => {
    const days = tripDays('2027-03-01', '2027-03-03', [
      { id: 'a', nights: 1 },
      { id: 'visit', nights: 0 },
      { id: 'b', nights: 1 },
    ]);
    expect(days.filter((d) => d.stops.some((x) => x.id === 'visit')).map((d) => d.date)).toEqual(['2027-03-02']);
    expect(days[1].stops.map((x) => x.id)).toEqual(['a', 'visit', 'b']);
  });

  it('opens a one-day trip with 0 nights', () => {
    expect(tripDays('2027-03-01', '2027-03-01', [{ id: 'a', nights: 0 }])).toEqual([
      { date: '2027-03-01', stops: [{ id: 'a', dayOffset: 0 }] },
    ]);
  });

  it('never goes past the end of the trip', () => {
    const days = tripDays('2027-03-01', '2027-03-03', s);
    expect(days.map((d) => d.date)).toEqual(['2027-03-01', '2027-03-02', '2027-03-03']);
    expect(days[2].stops).toEqual([{ id: 'paris', dayOffset: 2 }]);
  });
});

describe('trimToNights', () => {
  it('takes nights off the last city first and keeps every city', () => {
    expect(trimToNights(s, 2)).toEqual([{ id: 'paris', nights: 2 }, { id: 'rome', nights: 0 }]);
    expect(trimToNights(s, 5).map((x) => x.nights)).toEqual([3, 2]);
    expect(trimToNights(s, 0).map((x) => x.nights)).toEqual([0, 0]);
  });

  it('leaves a route that fits alone and does not change its input', () => {
    expect(trimToNights(s, 9)).toEqual(s);
    trimToNights(s, 1);
    expect(s.map((x) => x.nights)).toEqual([3, 4]);
  });
});

describe('sortDay', () => {
  it('puts timed items first in time order, then untimed by position', () => {
    const items = [
      { id: 'u2', startTime: null, position: 2 },
      { id: 'late', startTime: '18:00', position: 0 },
      { id: 'u1', startTime: null, position: 1 },
      { id: 'early-b', startTime: '09:00', position: 4 },
      { id: 'early-a', startTime: '09:00', position: 3 },
    ];
    expect(sortDay(items).map((x) => x.id)).toEqual(['early-a', 'early-b', 'late', 'u1', 'u2']);
    expect(items[0].id).toBe('u2');
  });
});

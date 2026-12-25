import { describe, expect, it } from 'vitest';
import { distanceKm, estimateMinutes, legsBetween, realMinutes, suggestMode } from './travel';

const PARIS = { lat: 48.8566, lng: 2.3522 };
const LYON = { lat: 45.764, lng: 4.8357 };
const at = (date: string, time: string) => ({ date, time });

describe('distance and estimates', () => {
  it('measures along the surface of the earth, also across the date line', () => {
    expect(Math.abs(distanceKm(PARIS, LYON) - 392)).toBeLessThan(3);
    expect(distanceKm(PARIS, PARIS)).toBe(0);
    expect(Math.round(distanceKm({ lat: 0, lng: 179.5 }, { lat: 0, lng: -179.5 }))).toBe(111);
    expect(Math.round(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 }))).toBe(20015);
  });

  it('estimates by car, train and flight only, in quarters of an hour and never 0', () => {
    expect((['car', 'train', 'flight', 'bus', 'ferry', 'other'] as const).map((mode) => estimateMinutes(400, mode))).toEqual([
      450, 345, 210, null, null, null,
    ]);
    expect(estimateMinutes(2, 'car')).toBe(15);
  });

  it('suggests the train under 500 km', () => {
    expect([0, 499, 500, 9_000].map(suggestMode)).toEqual(['train', 'train', 'flight', 'flight']);
    expect(suggestMode(distanceKm(PARIS, LYON))).toBe('train');
  });
});

describe('real duration', () => {
  it('review focus 4: counts across the date line, in both directions', () => {
    expect(realMinutes(at('2027-03-02', '20:00'), 'Asia/Tokyo', at('2027-03-02', '08:00'), 'Pacific/Honolulu')).toBe(7 * 60);
    expect(realMinutes(at('2027-03-02', '12:00'), 'Pacific/Honolulu', at('2027-03-03', '16:00'), 'Asia/Tokyo')).toBe(9 * 60);
  });

  it('review focus 4: counts a night in which the clocks change', () => {
    const night = (day: string, next: string) => realMinutes(at(day, '22:00'), 'Europe/Paris', at(next, '08:00'), 'Europe/Rome');
    expect(night('2027-03-27', '2027-03-28')).toBe(9 * 60);
    expect(night('2027-10-30', '2027-10-31')).toBe(11 * 60);
    expect(night('2027-06-01', '2027-06-02')).toBe(10 * 60);
  });

  it('takes the later of two equal clock times when only that is after the departure', () => {
    // 02:45 is there twice. Arriving at 02:15 is only possible in the second round.
    expect(realMinutes(at('2027-10-31', '02:45'), 'Europe/Paris', at('2027-10-31', '02:15'), 'Europe/Paris')).toBe(30);
  });

  it('takes a clock time that is skipped as if the clocks had not changed yet', () => {
    expect(realMinutes(at('2027-03-28', '01:30'), 'Europe/Paris', at('2027-03-28', '02:30'), 'Europe/Paris')).toBe(60);
  });

  it('is unknown without a time zone, and when the arrival is not after the departure', () => {
    const [noon, evening] = [at('2027-03-02', '12:00'), at('2027-03-02', '18:00')];
    expect(realMinutes(noon, null, evening, 'Europe/Paris')).toBeNull();
    expect(realMinutes(noon, 'Europe/Paris', evening, null)).toBeNull();
    expect(realMinutes(noon, 'Nowhere/Land', evening, 'Europe/Paris')).toBeNull();
    expect(realMinutes(evening, 'Europe/Paris', noon, 'Europe/Paris')).toBeNull();
    expect(realMinutes(noon, 'Europe/Paris', noon, 'Europe/Paris')).toBeNull();
  });
});

describe('the legs of a route', () => {
  const stop = (id: string, place: { lat: number; lng: number }) => ({ id, city: place });
  const [paris, lyon, tokyo] = [stop('p', PARIS), stop('l', LYON), stop('t', { lat: 35.68, lng: 139.69 })];

  it('has one between each two neighbours, suggested until it is chosen', () => {
    const legs = legsBetween([paris, lyon, tokyo], []);
    expect(legs).toEqual([
      { fromStopId: 'p', toStopId: 'l', km: 391, mode: 'train', estimatedMinutes: 345, minutes: null, depart: null, arrive: null, costMinor: null },
      expect.objectContaining({ fromStopId: 'l', toStopId: 't', mode: 'flight' }),
    ]);
    expect(legsBetween([], [])).toEqual([]);
    expect(legsBetween([paris], [])).toEqual([]);
  });

  it('keeps what was chosen for a pair only while it is one, in that direction', () => {
    const chosen = { fromStopId: 'p', toStopId: 'l', mode: 'bus' as const, minutes: 400, depart: null, arrive: null, costMinor: 900 };
    expect(legsBetween([tokyo, paris, lyon], [chosen])[1]).toEqual({ ...chosen, km: 391, estimatedMinutes: null });
    expect(legsBetween([lyon, paris], [chosen])[0]).toMatchObject({ mode: 'train', costMinor: null });
    expect(legsBetween([paris, tokyo, lyon], [chosen]).map(({ costMinor }) => costMinor)).toEqual([null, null]);
  });
});

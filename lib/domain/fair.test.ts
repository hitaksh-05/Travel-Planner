import { describe, expect, it } from 'vitest';
import { busFare, ceilingFor, choosePlaces, estimate, rankPlaces, reachKm, terrain, type Candidate } from './fair';

const near = { km: 185, days: 3, dailyInr: 3000, level: 'budget' as const, abroad: false };

describe('estimating what a place costs one person', () => {
  it('adds the return journey to the days there, as a range in whole hundreds', () => {
    // 2 x 185 x 1.2 + 100 + 3 x 3000 x 0.35 and 2 x 185 x 2.2 + 300 + 3 x 3000 x 0.6
    expect(estimate(near)).toEqual({ lowInr: 3600, highInr: 6600 });
  });
  it('grows with the distance, the days and the daily cost', () => {
    for (const more of [{ km: 600 }, { days: 4 }, { dailyInr: 5000 }]) {
      expect(estimate({ ...near, ...more }).highInr).toBeGreaterThan(estimate(near).highInr);
    }
  });
  it('makes ground travel dearer where the trip starts in a dearer country', () => {
    expect(estimate({ ...near, level: 'luxury' }).highInr).toBeGreaterThan(estimate(near).highInr);
  });
  it('prices another country as a flight', () => {
    expect(estimate({ ...near, abroad: true }).lowInr).toBeGreaterThan(10_000);
  });
});

describe('places that the straight line makes look too cheap', () => {
  const india = (admin: string) => ({ countryCode: 'IN', admin });
  const between = (from: string, to: string) => terrain(india(from), india(to));
  it('prices an island, or a place far from any railway, as a flight', () => {
    for (const [from, to] of [['Gujarat', 'Andaman and Nicobar'], ['Gujarat', 'Lakshadweep'], ['Gujarat', 'Ladakh'], ['Andaman and Nicobar', 'Gujarat']]) {
      expect(between(from, to).byAir).toBe(true);
    }
    expect(terrain({ countryCode: 'US', admin: 'California' }, { countryCode: 'US', admin: 'Hawaii' }).byAir).toBe(true);
    expect(terrain({ countryCode: 'ID', admin: 'Central Java' }, { countryCode: 'ID', admin: 'Bali' }).byAir).toBe(true);
  });
  it('keeps to the road within one island or one such region', () => {
    expect(between('Ladakh', 'Ladakh').byAir).toBe(false);
    expect(between('Gujarat', 'Rajasthan').byAir).toBe(false);
    expect(terrain({ countryCode: 'ID', admin: 'West Java' }, { countryCode: 'ID', admin: 'East Java' }).byAir).toBe(false);
    expect(terrain({ countryCode: 'MY', admin: 'Sabah' }, { countryCode: 'MY', admin: 'Sarawak' }).byAir).toBe(false);
  });
  it('knows where the roads go through mountains', () => {
    expect(between('Gujarat', 'Himachal Pradesh').mountain).toBe(true);
    expect(between('Gujarat', 'Rajasthan').mountain).toBe(false);
  });
  it('raises the estimate of both, and never below the road', () => {
    const far = { ...near, km: 2400, days: 5 };
    expect(estimate({ ...far, byAir: true }).lowInr).toBeGreaterThan(estimate(far).lowInr + 4000);
    expect(estimate({ ...far, byAir: true }).highInr).toBeGreaterThan(estimate(far).highInr);
    expect(estimate({ ...near, mountain: true }).highInr).toBeGreaterThan(estimate(near).highInr);
    expect(estimate({ ...near, km: 20_000, byAir: true }).lowInr).toBeGreaterThanOrEqual(estimate({ ...near, km: 20_000 }).lowInr);
  });
});

describe('how far a ceiling reaches', () => {
  it('is the farthest a town costing nothing by day would still fit', () => {
    const km = reachKm(9500, 3, 'budget');
    expect(estimate({ ...near, km, dailyInr: 0 }).highInr).toBeLessThanOrEqual(9500);
    expect(km).toBe(800);
    expect(reachKm(1000, 3, 'budget')).toBeLessThan(300);
    expect(reachKm(100, 3, 'budget')).toBe(0);
  });
  it('is limited by the days', () => {
    expect(reachKm(10_000_000, 1, 'budget')).toBe(200);
    expect(reachKm(10_000_000, 9, 'budget')).toBe(20_038);
  });
});

describe('the ceiling taken from the lowest budget', () => {
  it('is always below it, and on a coarse step', () => {
    expect(ceilingFor(10_000)).toBe(9500);
    expect(ceilingFor(10_001)).toBe(9500);
    expect(ceilingFor(12_000)).toBe(11_875);
    expect(ceilingFor(9500)).toBe(7600);
    expect(ceilingFor(25_000)).toBe(23_750);
    for (const budget of [1000, 4750, 9999, 77_000, 3_333_333, 9_500_000]) expect(ceilingFor(budget)).toBeLessThan(budget);
  });
  it('is nothing for a budget below the first step', () => {
    expect(ceilingFor(900)).toBe(0);
    expect(ceilingFor(0)).toBe(0);
  });
});

const place = (key: string, km: number, more: Partial<Candidate> = {}): Candidate => ({
  key,
  km,
  lat: 20 + km / 111,
  lng: 72,
  ring: Math.min(3, Math.floor(km / 100)),
  popularity: 0,
  population: 10_000,
  lowInr: km * 2,
  highInr: km * 4,
  ...more,
});

describe('choosing which places to look at', () => {
  it('takes them from each distance in turn, the best known first, and not next to each other', () => {
    const places = [
      place('big', 50, { population: 900_000 }),
      place('neighbour', 60, { population: 800_000 }),
      place('small', 150),
      place('famous', 250, { popularity: 80 }),
      place('other', 260, { population: 500_000 }),
      place('far', 350),
    ];
    expect(choosePlaces(places, 4).map(({ key }) => key)).toEqual(['big', 'small', 'famous', 'far']);
    expect(choosePlaces(places, 10).map(({ key }) => key)).not.toContain('neighbour');
  });
});

describe('ranking', () => {
  const places = [place('a', 100), place('b', 200), place('c', 300), place('d', 90)];
  it('puts more matched wishes first, then the cheaper', () => {
    const matched = new Map([['c', 2], ['b', 1], ['a', 1]]);
    expect(rankPlaces(places, matched, 3).map(({ key, matched }) => [key, matched])).toEqual([
      ['c', 2],
      ['a', 1],
      ['b', 1],
    ]);
  });
  it('without wishes keeps the ones first chosen, cheapest first, and says nothing of wishes', () => {
    expect(rankPlaces(places, new Map(), 3).map(({ key, matched }) => [key, matched])).toEqual([
      ['a', null],
      ['b', null],
      ['c', null],
    ]);
  });
});

describe('the estimate over distance', () => {
  it('never makes a farther town cheaper', () => {
    for (const level of ['budget', 'moderate', 'luxury'] as const) {
      let before = { lowInr: 0, highInr: 0 };
      for (let km = 30; km <= 3_000; km++) {
        const range = estimate({ km, days: 3, dailyInr: 3_000, level, abroad: false });
        expect(range.lowInr, `${level} ${km}`).toBeGreaterThanOrEqual(before.lowInr);
        expect(range.highInr, `${level} ${km}`).toBeGreaterThanOrEqual(before.highInr);
        before = range;
      }
    }
  });
});

describe('bus travel from a town in India', () => {
  const india = (admin: string) => ({ countryCode: 'IN', admin });
  const trip = { km: 500, days: 1, dailyInr: 0, level: 'budget' as const, abroad: false };

  it('uses the published fare of the state it starts in, or a typical one', () => {
    expect(busFare(india('Rajasthan'), india('Gujarat'))).toEqual({ perKm: 0.95, hill: false, state: 'Rajasthan' });
    expect(busFare(india('Gujarat'), india('Rajasthan'))).toEqual({ perKm: 1.3, hill: false, state: null });
  });

  it('uses the hill fare of the state gone to, when that is in the hills', () => {
    expect(busFare(india('Punjab'), india('Himachal Pradesh'))).toEqual({ perKm: 2.5, hill: true, state: 'Himachal Pradesh' });
    expect(busFare(india('Punjab'), india('Sikkim'))).toEqual({ perKm: 1.94, hill: true, state: null });
  });

  it('is not used abroad or in other countries', () => {
    expect(busFare(india('Punjab'), { countryCode: 'NP', admin: '' })).toBeUndefined();
    expect(busFare({ countryCode: 'US', admin: 'Ohio' }, { countryCode: 'US', admin: 'Ohio' })).toBeUndefined();
  });

  it('is there and back by road, which is longer than the straight line', () => {
    // 2 x 500 km x 0.95 x 1.2, and from 2 x 500 x 0.95 x 1.4 x 1.5 for a longer road and a better bus.
    expect(estimate({ ...trip, bus: busFare(india('Rajasthan'), india('Gujarat')) })).toEqual({ lowInr: 1_200, highInr: 2_300 });
  });
});

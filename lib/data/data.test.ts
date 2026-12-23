import { describe, expect, it } from 'vitest';
import { READY_MADE_ITINERARIES } from '../readyMadeItineraries';
import { SEED_ACTIVITIES, SEED_CITIES } from '../seedData';
import { ACTIVITIES } from './activities';
import { CITIES } from './cities';
import { READY_MADE_TRIPS } from './readyMade';

const cityKeys = new Set(CITIES.map((city) => city.key));

describe('catalogue data', () => {
  it('has unique keys and real countries', () => {
    for (const items of [CITIES, ACTIVITIES, READY_MADE_TRIPS]) {
      expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
    }
    const countries = new Intl.DisplayNames('en', { type: 'region' });
    for (const { countryCode, countryName } of CITIES) expect(countries.of(countryCode)).toBe(countryName);
  });

  it('keeps the existing cities and activities', () => {
    expect(SEED_CITIES.filter((city) => !cityKeys.has(city.id))).toEqual([]);
    for (const old of SEED_ACTIVITIES) {
      expect(ACTIVITIES.find((activity) => activity.key === old.id)).toMatchObject({
        cityKey: old.cityId,
        costInr: old.estimatedCost,
        durationMin: old.durationMinutes,
      });
    }
  });

  it('defect 3: every city in every ready-made trip exists', () => {
    const used = READY_MADE_TRIPS.flatMap((trip) => trip.days.map((day) => day.cityKey));
    expect(used.filter((key) => !cityKeys.has(key))).toEqual([]);
  });

  it('puts each ready-made activity on its own day, losing none', () => {
    for (const old of READY_MADE_ITINERARIES) {
      const trip = READY_MADE_TRIPS.find((t) => t.key === old.id)!;
      expect(trip.days.map((day) => day.title)).toEqual(old.days.map((day) => day.title));
      expect(trip.days.flatMap((day) => day.activities)).toEqual(old.days.flatMap((day) => day.activities));
      for (const day of trip.days) expect(day.activities).toHaveLength(1);
    }
    const rajasthan = READY_MADE_TRIPS.find((trip) => trip.key === 'rajasthan-heritage')!;
    expect(rajasthan.days[3]).toMatchObject({ cityKey: 'jodhpur', activities: ['Mehrangarh Fort and market'] });
  });
});

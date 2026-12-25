import { describe, expect, it } from 'vitest';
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

  it('defect 3: every city in every ready-made trip exists', () => {
    const used = READY_MADE_TRIPS.flatMap((trip) => trip.days.map((day) => day.cityKey));
    expect(used.filter((key) => !cityKeys.has(key))).toEqual([]);
  });
});

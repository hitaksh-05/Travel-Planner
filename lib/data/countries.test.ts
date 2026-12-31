import { describe, expect, it } from 'vitest';
import { COUNTRIES, fromPriceLevels } from './countries';
import { PRICE_LEVELS } from './priceLevels';

describe('the daily cost of a country', () => {
  it('follows the World Bank price levels where there are some', () => {
    expect(fromPriceLevels('CH')).toBe(true);
    // India's figure is our own, so it is not said to come from the price levels: the others are measured against it.
    expect(fromPriceLevels('IN')).toBe(false);
    expect(COUNTRIES.IN.dailyCostInr).toBe(3_000);
    // 0.6 x 228.4, 0.25 x 199.2 and 0.15 x 284.5 of Switzerland, against the same of India.
    expect(COUNTRIES.CH.dailyCostInr).toBe(14_600);
  });

  it('stays our own guess elsewhere', () => {
    expect(fromPriceLevels('AQ')).toBe(false);
    expect(COUNTRIES.AQ.dailyCostInr).toBe(20_000);
  });

  it('has price levels only for countries in the list', () => {
    expect(Object.keys(PRICE_LEVELS).filter((code) => !COUNTRIES[code])).toEqual([]);
    expect(Object.keys(PRICE_LEVELS).length).toBeGreaterThan(170);
  });
});

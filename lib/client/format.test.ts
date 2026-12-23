import { afterEach, describe, expect, it } from 'vitest';
import { formatDate, formatMoney } from './format';

const zone = process.env.TZ;
afterEach(() => {
  process.env.TZ = zone;
});

describe('amounts', () => {
  it.each([
    [3_780_000, 'INR', '₹37,800'],
    [1_250, 'USD', '$12.50'],
    [1_205, 'EUR', '€12.05'],
    [172_710, 'JPY', '¥172,710'],
    [0, 'GBP', '£0'],
  ])('shows %i %s as %s', (minor, currency, text) => {
    expect(formatMoney(minor, currency)).toBe(text);
  });
});

describe('dates', () => {
  it.each(['America/Los_Angeles', 'UTC', 'Pacific/Kiritimati'])('are the same in %s', (TZ) => {
    process.env.TZ = TZ;
    expect(formatDate('2027-03-01', 'date')).toBe('Mar 1, 2027');
    expect(formatDate('2027-03-01', 'day')).toBe('Mon, Mar 1');
  });
});

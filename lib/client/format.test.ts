import { afterEach, describe, expect, it } from 'vitest';
import { formatsFor, parseMoneyInput, moneyInput } from './format';

const { currencyOptions: CURRENCY_OPTIONS, formatDate, formatMoney, formatRupees, formatDuration } = formatsFor('en');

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

describe('typed amounts', () => {
  it.each([
    ['1200', 'INR', 120_000],
    ['1,200', 'INR', 120_000],
    ['1,20,000', 'INR', 12_000_000],
    ['₹ 1,200.50', 'INR', 120_050],
    ['INR 5', 'INR', 500],
    ['$0.1', 'USD', 10],
    ['1.1', 'USD', 110],
    ['12,50', 'EUR', 1_250],
    ['1.200,50', 'EUR', 120_050],
    ['1 200,5', 'EUR', 120_050],
    ['1\u202f200', 'EUR', 120_000],
    ["1'200", 'CHF', 120_000],
    ['１２００', 'JPY', 1_200],
    ['1,200', 'JPY', 1_200],
    ['0', 'EUR', 0],
    ['10,000,000,000', 'EUR', 1_000_000_000_000],
  ])('reads %j in %s', (text, currency, minor) => {
    expect(parseMoneyInput(text, currency)).toBe(minor);
  });

  it.each([
    ['', 'EUR'],
    [' ', 'EUR'],
    ['abc', 'EUR'],
    ['-5', 'EUR'],
    ['1.234', 'EUR'],
    ['1.5', 'JPY'],
    ['1,5', 'JPY'],
    ['1.2.3', 'EUR'],
    ['1,2,3', 'EUR'],
    ['5 USD', 'EUR'],
    ['1e3', 'EUR'],
    ['.', 'EUR'],
    ['10,000,000,000.01', 'EUR'],
  ])('refuses %j in %s rather than guess', (text, currency) => {
    expect(parseMoneyInput(text, currency)).toBeNull();
  });

  it.each(['INR', 'JPY', 'CHF', 'SEK'])('reads back what is shown in %s', (currency) => {
    expect(parseMoneyInput(formatMoney(123_456, currency), currency)).toBe(123_456);
  });
});

it('formatRupees writes whole rupees, and currencies have a name', () => {
  expect(formatRupees(37800)).toBe('₹37,800');
  expect(CURRENCY_OPTIONS).toContainEqual({ value: 'EUR', label: 'EUR – Euro' });
});

it('writes amounts so that they can be typed again', () => {
  for (const [minor, currency, text] of [[120_050, 'EUR', '1200.50'], [120_000, 'EUR', '1200'], [5, 'USD', '0.05'], [1200, 'JPY', '1200']] as const) {
    expect(moneyInput(minor, currency)).toBe(text);
    expect(parseMoneyInput(text, currency)).toBe(minor);
  }
});

it('writes durations', () => {
  expect([45, 120, 90].map(formatDuration)).toEqual(['45 min', '2 hr', '1 hr 30 min']);
});

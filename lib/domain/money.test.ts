import { describe, expect, it } from 'vitest';
import { CURRENCIES, convertMinor, inrToMinor, minorDigits, splitEvenly } from './money';

describe('CURRENCIES', () => {
  it('is EUR plus the currencies the ECB publishes daily', () => {
    expect(CURRENCIES).toHaveLength(30);
    expect(new Set(CURRENCIES).size).toBe(30);
    for (const code of ['INR', 'USD', 'GBP', 'JPY', 'EUR']) expect(CURRENCIES).toContain(code);
    for (const gone of ['BGN', 'HRK', 'RUB']) expect(CURRENCIES).not.toContain(gone);
  });
});

describe('minorDigits', () => {
  it("gives each currency's normal number of decimals", () => {
    expect(minorDigits('INR')).toBe(2);
    expect(minorDigits('EUR')).toBe(2);
    for (const code of ['JPY', 'KRW', 'ISK']) expect(minorDigits(code)).toBe(0);
  });
});

describe('inrToMinor', () => {
  it('defect 17: converts rupees with the given rate and decimals', () => {
    expect(inrToMinor(100, 'INR', 1)).toBe(10000);
    expect(inrToMinor(100, 'JPY', 1.8)).toBe(180);
    expect(inrToMinor(1000, 'USD', 0.012)).toBe(1200);
    expect(inrToMinor(1, 'JPY', 1.8)).toBe(2);
  });
});

describe('convertMinor', () => {
  it('converts between currencies with different decimals', () => {
    expect(convertMinor(1000, 'USD', 'JPY', 150)).toBe(1500);
    expect(convertMinor(1500, 'JPY', 'USD', 1 / 150)).toBe(1000);
    expect(convertMinor(10000, 'INR', 'EUR', 0.011)).toBe(110);
    expect(convertMinor(333, 'USD', 'EUR', 0.9)).toBe(300);
    expect(convertMinor(0, 'USD', 'JPY', 150)).toBe(0);
  });

  it('rounds exact halves up, although 0.29 is stored as slightly less', () => {
    expect(convertMinor(50, 'USD', 'EUR', 0.29)).toBe(15); // 14.5
    expect(convertMinor(49, 'USD', 'EUR', 0.29)).toBe(14); // 14.21
    expect(convertMinor(150, 'USD', 'JPY', 1.15 / 1.5)).toBe(1); // 1.15
    expect(inrToMinor(0.145, 'USD', 1)).toBe(15); // 14.5
    expect(inrToMinor(1, 'JPY', 0.4999)).toBe(0);
  });

  it('agrees with exact arithmetic for every tie of a two-decimal rate', () => {
    for (let hundredths = 1; hundredths <= 300; hundredths++) {
      for (const minor of [1, 5, 50, 150, 1_050, 99_950, 1_000_050, 100_000_000_050]) {
        const exact = (BigInt(minor) * BigInt(hundredths) + BigInt(50)) / BigInt(100);
        expect(convertMinor(minor, 'USD', 'EUR', hundredths / 100), `${minor} x ${hundredths}`).toBe(Number(exact));
      }
    }
  });
});

describe('splitEvenly', () => {
  it('adds up exactly, giving leftover units to the first parts', () => {
    expect(splitEvenly(100, 3)).toEqual([34, 33, 33]);
    expect(splitEvenly(2, 4)).toEqual([1, 1, 0, 0]);
    expect(splitEvenly(0, 2)).toEqual([0, 0]);
    expect(splitEvenly(7, 1)).toEqual([7]);
  });
});

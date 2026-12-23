import { describe, expect, it } from 'vitest';
import { addDays, isDateStr, nightsBetween, todayLocal } from './dates';

describe('isDateStr', () => {
  it('defect 8: rejects words, impossible dates and other shapes', () => {
    for (const bad of ['banana', '2027-02-29', '2027-13-01', '2027-04-31', '2027-1-1', '2027-01-01T00:00:00Z', '', 20270101, null, undefined]) {
      expect(isDateStr(bad), String(bad)).toBe(false);
    }
  });

  it('accepts real calendar dates, including leap days', () => {
    expect(isDateStr('2027-01-31')).toBe(true);
    expect(isDateStr('2028-02-29')).toBe(true);
  });
});

describe('addDays', () => {
  it('crosses leap days, month ends and year ends', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('is not moved by clock changes', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29'); // Europe
    expect(addDays('2027-03-13', 1)).toBe('2027-03-14'); // North America
    expect(addDays('2027-11-07', 1)).toBe('2027-11-08');
  });
});

describe('nightsBetween', () => {
  it('counts nights, negative when the end is first', () => {
    expect(nightsBetween('2027-03-01', '2027-03-10')).toBe(9);
    expect(nightsBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(nightsBetween('2027-03-01', '2027-03-01')).toBe(0);
    expect(nightsBetween('2027-03-02', '2027-03-01')).toBe(-1);
  });
});

describe('todayLocal', () => {
  const t = new Date('2027-01-01T01:00:00Z');

  it("follows the viewer's own calendar on either side of UTC", () => {
    expect(todayLocal(t, 'America/Los_Angeles')).toBe('2026-12-31');
    expect(todayLocal(t, 'Pacific/Kiritimati')).toBe('2027-01-01');
    expect(todayLocal(new Date('2026-12-31T23:00:00Z'), 'Asia/Kolkata')).toBe('2027-01-01');
  });

  it("uses the machine's time zone when none is given", () => {
    const local = new Date(2027, 4, 6, 0, 30);
    expect(todayLocal(local)).toBe('2027-05-06');
  });

  it('defaults to now', () => {
    expect(isDateStr(todayLocal())).toBe(true);
  });
});

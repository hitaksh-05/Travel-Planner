import { describe, expect, it } from 'vitest';
import { openAt, parseOpeningHours } from './openingHours';

// March 1, 2027 is a Monday.
const at = (hours: string, date: string, time: string | null, minutes: number | null = null) =>
  openAt(parseOpeningHours(hours)!, date, time, minutes);

describe('opening hours', () => {
  it('knows days and times, and the breaks between them', () => {
    const hours = 'Mo-Fr 09:00-12:00,14:00-18:00; Sa 10:00-13:00';
    expect(at(hours, '2027-03-01', '09:00')).toBe('open');
    expect(at(hours, '2027-03-01', '12:00')).toBe('closed');
    expect(at(hours, '2027-03-06', '10:30')).toBe('open');
    expect(at(hours, '2027-03-07', '10:30')).toBe('closed');
  });

  it('without a time only looks at the day', () => {
    expect(at('Tu-Su 09:00-17:00', '2027-03-01', null)).toBe('closed');
    expect(at('Tu-Su 09:00-17:00', '2027-03-02', null)).toBe('open');
  });

  it('says when it closes before the end', () => {
    expect(at('09:00-17:00', '2027-03-01', '16:00', 60)).toBe('open');
    expect(at('09:00-17:00', '2027-03-01', '16:00', 90)).toBe('closesEarly');
    expect(at('24/7', '2027-03-01', '23:00', 180)).toBe('open');
  });

  it('takes times that touch or overlap as one', () => {
    expect(at('09:00-12:00,12:00-18:00', '2027-03-01', '11:00', 120)).toBe('open');
    expect(at('12:00-18:00,09:00-13:00', '2027-03-01', '11:00', 180)).toBe('open');
    expect(at('09:00-12:00,12:00-18:00', '2027-03-01', '17:00', 120)).toBe('closesEarly');
    expect(at('09:00-12:00,12:30-18:00', '2027-03-01', '11:00', 120)).toBe('closesEarly');
    expect(at('Fr 18:00-02:00; Sa 02:00-06:00', '2027-03-06', '01:00', 120)).toBe('open');
  });

  it('lets a later rule take the place of an earlier one', () => {
    expect(at('Mo-Su 09:00-17:00; Mo off', '2027-03-01', '10:00')).toBe('closed');
    expect(at('Mo-Su 09:00-17:00; Mo off', '2027-03-02', '10:00')).toBe('open');
    expect(at('Mo-Su 09:00-17:00; We 09:00-21:00', '2027-03-03', '20:00')).toBe('open');
  });

  it('goes on after midnight', () => {
    expect(at('Fr 18:00-02:00', '2027-03-06', '01:00')).toBe('open');
    expect(at('Fr 18:00-02:00', '2027-03-06', '03:00')).toBe('closed');
    expect(at('Fr 18:00-02:00', '2027-03-05', '01:00')).toBe('closed');
  });

  it('knows months, also around the new year, and days around the weekend', () => {
    expect(at('Apr-Oct: 09:00-18:00', '2027-03-01', '10:00')).toBe('closed');
    expect(at('Apr-Oct Mo-Su 09:00-18:00; Nov-Mar 10:00-16:00', '2027-03-01', '10:00')).toBe('open');
    expect(at('Sa-Mo 09:00-18:00', '2027-03-01', '10:00')).toBe('open');
    expect(at('Mo,We 09:00-18:00', '2027-03-02', '10:00')).toBe('closed');
  });

  it('leaves out what is said about public holidays', () => {
    expect(at('Mo-Fr,PH 09:00-17:00; PH off;', '2027-03-01', '10:00')).toBe('open');
  });

  it.each([
    '', 'by appointment', '"on request"', 'Mo-Fr 09:00+', 'sunrise-sunset', 'We[1] 10:00-12:00', 'Mo-Fr', 'PH off',
    'SH 09:00-17:00', 'Mo-Fr 09:00-12:00, Sa 10:00-12:00', 'Mar 1-Oct 31 09:00-17:00', 'Mo-Fr 9-17', 'Mo-Fr 25:00-26:00',
    '09:00-17:00 || "ask"', 'week 1-20 09:00-17:00', '2027 09:00-17:00', 'Mo-Fr 09:75-17:00',
  ])('does not guess what "%s" means', (hours) => expect(parseOpeningHours(hours)).toBeNull());
});

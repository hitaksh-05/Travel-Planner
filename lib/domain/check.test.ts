import { describe, expect, it } from 'vitest';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import { checkTrip, type CheckFacts, type FindingCode } from './check';
import type { LegView } from './travel';
import type { PlannedActivity, TripView } from './types';

const facts = (more: Partial<CheckFacts> = {}): CheckFacts => ({ hours: new Map(), holidays: new Map([['IT', []]]), ...more });
const find = (trip: TripView, code: FindingCode, more?: Partial<CheckFacts>) =>
  checkTrip(trip, facts(more)).findings.filter((finding) => finding.code === code);

const act = (id: string, dayOffset: number | null, startTime: string | null, durationMin: number | null = null) =>
  testActivity(id, id.toUpperCase(), { dayOffset, startTime, durationMin });
/** Rome 4 nights from March 1, 2027, a Monday, then Milan 5. */
const twoCities = (rome: PlannedActivity[] = [], milan: PlannedActivity[] = [], leg: Partial<LegView> = {}) => {
  const trip = testTrip([['rome', 'Rome', 4, rome], ['milan', 'Milan', 5, milan]]);
  return { ...trip, legs: [{ ...trip.legs[0], ...leg }] };
};
const on = (date: string, time: string) => ({ date, time });

describe('full days', () => {
  it.each([
    [720, []],
    [721, ['fullDay']],
    [960, ['fullDay']],
    [961, ['overfullDay']],
  ])('%i minutes on a day', (minutes, codes) => {
    const trip = twoCities([act('a', 1, null, minutes - 60), act('b', 1, null, 60), act('c', 2, null, 60)]);
    const found = checkTrip(trip, facts()).findings.filter(({ code }) => code.endsWith('Day'));
    expect(found.map(({ code }) => code)).toEqual(codes);
    if (found[0]) expect(found[0]).toMatchObject({ minutes, date: '2027-03-02', place: { kind: 'activity', id: 'a' } });
  });

  it('adds the travel of that day', () => {
    const leg = { minutes: 300, depart: on('2027-03-05', '12:00'), arrive: on('2027-03-05', '17:00') };
    expect(find(twoCities([act('a', 4, null, 240)], [act('b', 0, null, 240)], leg), 'fullDay')).toMatchObject([{ minutes: 780 }]);
    expect(find(twoCities([act('a', 4, null, 240)], [act('b', 0, null, 240)], { estimatedMinutes: 300 }), 'fullDay')).toHaveLength(1);
  });

  it('splits a night on the way, without the hours of sleep', () => {
    const leg = { minutes: 600, depart: on('2027-03-05', '22:00'), arrive: on('2027-03-06', '08:00') };
    const trip = twoCities([act('a', 4, null, 610)], [act('b', 1, null, 610)], leg);
    expect(find(trip, 'fullDay')).toMatchObject([{ date: '2027-03-05', minutes: 730 }, { date: '2027-03-06', minutes: 730 }]);
  });

  it('only warns of a single long journey', () => {
    const trip = twoCities([], [], { estimatedMinutes: 1600 });
    expect(find(trip, 'fullDay')).toMatchObject([{ minutes: 1440, level: 'warning' }]);
    expect(find(twoCities([act('a', 4, null, 60)], [], { estimatedMinutes: 1600 }), 'overfullDay')).toHaveLength(1);
  });

  it('leaves out what takes several days, and what is after midnight', () => {
    expect(find(twoCities([act('a', 1, null, 3000), act('b', 2, '18:00', 1000)]), 'overfullDay')).toEqual([]);
  });
});

describe('clashes', () => {
  it('finds times that overlap, once for each activity', () => {
    const trip = twoCities([act('a', 1, '10:00', 120), act('b', 1, '11:00', 15), act('c', 1, '11:30', 10), act('d', 1, '12:00')]);
    expect(find(trip, 'clash')).toMatchObject([
      { level: 'problem', name: 'B', other: 'A', time: '11:00', key: 'clash:a:b' },
      { name: 'C', other: 'A' },
    ]);
  });

  it('finds the same time without durations, and what goes on after midnight', () => {
    expect(find(twoCities([act('a', 1, '10:00'), act('b', 1, '10:00')]), 'clash')).toHaveLength(1);
    expect(find(twoCities([act('a', 1, '23:00', 180), act('b', 2, '01:00')]), 'clash')).toHaveLength(1);
    expect(find(twoCities([act('a', 1, '10:00', 60), act('b', 2, '10:00'), act('c', 1, '11:00'), act('d', null, '10:00')]), 'clash')).toEqual([]);
  });

  it('compares two cities on a day of travel, unless the times of travel are known or the clocks differ a lot', () => {
    const [rome, milan] = [[act('a', 4, '14:00', 60)], [act('b', 0, '10:00')]];
    expect(find(twoCities(rome, milan), 'clashOnTheWay')).toMatchObject([{ name: 'B', to: 'Milan', other: 'A', from: 'Rome' }]);
    expect(find(twoCities(rome, [act('b', 0, '15:00')]), 'clashOnTheWay')).toEqual([]);
    const known = { depart: on('2027-03-05', '16:00'), arrive: on('2027-03-05', '19:00') };
    expect(find(twoCities(rome, milan, known), 'clashOnTheWay')).toEqual([]);
    const far = twoCities(rome, milan);
    far.stops[1].city.lng = 120;
    expect(find(far, 'clashOnTheWay')).toEqual([]);
  });
});

describe('travel', () => {
  const leg = { minutes: 180, depart: on('2027-03-05', '12:00'), arrive: on('2027-03-05', '15:00') };

  it('finds what is after leaving and before arriving', () => {
    const rome = [act('a', 4, '11:00', 60), act('b', 4, '11:00', 90), act('c', 4, '13:00'), act('d', 4, null)];
    const milan = [act('e', 0, '14:59'), act('f', 0, '15:00'), act('g', 0, null)];
    expect(find(twoCities(rome, milan, leg), 'afterDeparture')).toMatchObject([{ name: 'B' }, { name: 'C', city: 'Rome', depart: leg.depart }]);
    expect(find(twoCities(rome, milan, leg), 'beforeArrival')).toMatchObject([{ name: 'E', level: 'problem', city: 'Milan' }]);
  });

  it('counts whole days for activities without a time', () => {
    const night = { depart: on('2027-03-04', '22:00'), arrive: on('2027-03-06', '08:00') };
    const trip = twoCities([act('a', 4, null), act('b', 3, null)], [act('c', 0, null), act('d', 1, null)], night);
    expect(find(trip, 'afterDeparture')).toMatchObject([{ name: 'A' }]);
    expect(find(trip, 'beforeArrival')).toMatchObject([{ name: 'C' }]);
  });

  it('notes times that are missing, but not within a city', () => {
    expect(find(twoCities(), 'legTimes')).toMatchObject([{ level: 'note', place: { kind: 'leg', stopId: 's-rome' } }]);
    expect(find(twoCities([], [], { depart: leg.depart }), 'legTimes')).toHaveLength(1);
    expect(find(twoCities([], [], leg), 'legTimes')).toEqual([]);
    expect(find(testTrip([['rome', 'Rome', 4], ['rome', 'Rome', 5]]), 'legTimes')).toEqual([]);
  });

  it('warns of a long way to a short stop, but not of the way home', () => {
    const long = (nights: number, minutes: number, last = 'pisa', plans: PlannedActivity[] = []) => {
      const trip = testTrip([['rome', 'Rome', 4], ['milan', 'Milan', nights, plans], ['pisa', 'Pisa', 2]]);
      if (last === 'milan') trip.stops.pop();
      return find({ ...trip, legs: trip.legs.slice(0, trip.stops.length - 1).map((each) => ({ ...each, minutes: each.toStopId === 's-milan' ? minutes : 60 })) }, 'longLeg');
    };
    expect(long(1, 361)).toMatchObject([{ minutes: 361, nights: 1, to: 'Milan' }]);
    expect(long(0, 361)).toHaveLength(1);
    expect(long(1, 360)).toEqual([]);
    expect(long(2, 900)).toEqual([]);
    expect(long(0, 900, 'milan')).toEqual([]);
    expect(long(0, 900, 'milan', [act('a', 0, null)])).toHaveLength(1);
  });
});

describe('opening hours', () => {
  const trip = twoCities([act('a', 0, '10:00', 120), act('b', 1, null), act('c', null, null)]);

  it('finds what is closed or closes too early', () => {
    const hours = new Map([['a', 'Tu-Su 09:00-17:00'], ['b', 'Mo 09:00-17:00']]);
    expect(find(trip, 'closed', { hours })).toMatchObject([
      { name: 'A', level: 'problem', hours: 'Tu-Su 09:00-17:00', date: '2027-03-01' },
      { name: 'B', date: '2027-03-02' },
    ]);
    expect(find(trip, 'closesEarly', { hours: new Map([['a', '09:00-11:00']]) })).toMatchObject([{ level: 'warning' }]);
  });

  it('says what it could not check instead of guessing', () => {
    const hours = new Map([['a', 'Tu-Su 09:00-17:00'], ['b', 'when the bell rings']]);
    const { findings, notChecked } = checkTrip(trip, { hours, holidays: new Map([['IT', [{ date: '2027-03-01', name: 'Feast' }]]]) });
    expect(findings.filter(({ code }) => code === 'closed')).toEqual([]);
    expect(notChecked).toEqual({ hours: 2, durations: 1, holidays: [] });
    expect(checkTrip(trip, { hours, holidays: new Map() }).notChecked.holidays).toEqual(['Italy']);
  });
});

describe('what is not planned', () => {
  it('finds nights without a city and stops without anything', () => {
    const trip = testTrip([['rome', 'Rome', 0], ['pisa', 'Pisa', 0], ['milan', 'Milan', 5], ['bari', 'Bari', 0]]);
    expect(find(trip, 'unplannedNights')).toMatchObject([{ count: 4, date: '2027-03-06' }]);
    expect(find(trip, 'emptyStop')).toMatchObject([{ city: 'Pisa' }]);
  });

  it('counts empty days in each city, apart from days of travel', () => {
    const found = find(twoCities([act('a', 1, null)]), 'emptyDays');
    expect(found).toMatchObject([
      { city: 'Rome', count: 2, place: { kind: 'day', stopId: 's-rome', day: 2 } },
      { city: 'Milan', count: 4, date: '2027-03-06' },
    ]);
  });
});

it('budget: over the target, and what the total leaves out', () => {
  const trip = twoCities();
  expect(find(trip, 'overTarget')).toEqual([]);
  const over = { ...trip, budget: { ...trip.budget, remainingMinor: -500, unpricedActivities: 3 } };
  expect(find(over, 'overTarget')).toMatchObject([{ minor: 500, currency: 'EUR', level: 'warning' }]);
  expect(find(over, 'unpricedActivities')).toMatchObject([{ count: 3, level: 'note' }]);
  expect(find(over, 'unpricedTravel')).toMatchObject([{ count: 1 }]);
  expect(find(twoCities([], [], { costMinor: 0 }), 'unpricedTravel')).toEqual([]);
});

describe('Schengen', () => {
  const stay = (...parts: [country: string, nights: number][]) => {
    const nights = parts.reduce((sum, [, each]) => sum + each, 0);
    const trip = testTrip(parts.map(([country, each], i) => [`${country}${i}`, country, each]), { endDate: '2028-02-29' });
    trip.stops.forEach((stop, i) => (stop.city.countryCode = parts[i][0]));
    return find({ ...trip, unplannedNights: 365 - nights }, 'schengen');
  };
  it('counts both the first and the last day', () => {
    expect(stay(['IT', 89])).toEqual([]);
    expect(stay(['IT', 40], ['FR', 50])).toMatchObject([{ days: 91, level: 'warning' }]);
  });
  it('leaves out other countries, and what is more than 180 days ago', () => {
    expect(stay(['IT', 89], ['GB', 20])).toEqual([]);
    expect(stay(['IT', 80], ['GB', 100], ['IT', 80])).toEqual([]);
    expect(stay(['IT', 80], ['GB', 30], ['IT', 40])).toMatchObject([{ days: 122 }]);
  });
});

it('gives each public holiday once, and a reminder of the entry rules for each country', () => {
  const holidays = new Map([['IT', [{ date: '2027-03-05', name: 'Feast' }, { date: '2027-03-11', name: 'Later' }]]]);
  expect(find(twoCities(), 'holiday', { holidays })).toMatchObject([{ name: 'Feast', key: 'holiday:IT:2027-03-05', place: { day: 4 } }]);
  expect(find(twoCities(), 'entry')).toMatchObject([{ key: 'entry:IT', country: 'Italy', level: 'note' }]);
});

it('puts the worst first, then goes by date', () => {
  const trip = twoCities([act('a', 3, '10:00'), act('b', 3, '10:00'), act('c', 1, '10:00'), act('d', 1, '10:00')]);
  const { findings } = checkTrip(trip, facts());
  expect(findings.slice(0, 2).map(({ date }) => date)).toEqual(['2027-03-02', '2027-03-04']);
  const levels = findings.map(({ level }) => level);
  expect(levels.lastIndexOf('problem')).toBeLessThan(levels.indexOf('note'));
  expect(checkTrip(testTrip([]), facts()).findings.map(({ code }) => code)).toEqual(['unplannedNights']);
});

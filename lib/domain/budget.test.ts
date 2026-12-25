import { describe, expect, it } from 'vitest';
import { computeBudget, type Budget, type BudgetInput, type Category } from './budget';
import { addDays, nightsBetween } from './dates';

const base: BudgetInput = {
  startDate: '2027-03-01',
  endDate: '2027-03-10',
  travellers: 2,
  currency: 'INR',
  inrRate: 1,
  estimateAccommodation: true,
  estimateFood: true,
  targetMinor: null,
  stops: [
    { id: 'a', nights: 3, dailyCostInr: 10000, activities: [] },
    { id: 'b', nights: 4, dailyCostInr: 5000, activities: [] },
  ],
  expenses: [],
};

const noEstimates = { ...base, estimateAccommodation: false, estimateFood: false };
const dayTotals = (b: Budget) => b.days.map((d) => d.totalMinor);
const sum = (values: number[]) => values.reduce((a, v) => a + v, 0);
const categorySum = (b: Budget) => sum(Object.values(b.categories).map((c) => c.totalMinor));

describe('computeBudget estimates', () => {
  const b = computeBudget(base);

  it('charges 40% per night and 30% per day, per traveller', () => {
    expect(b.categories.accommodation).toEqual({ totalMinor: 4000000, estimateMinor: 4000000 });
    expect(b.categories.food).toEqual({ totalMinor: 3300000, estimateMinor: 3300000 });
    expect(b.totalMinor).toBe(7300000);
    expect(categorySum(b)).toBe(b.totalMinor);
  });

  it('puts food in the city slept in, plus the last departure day, and nothing on unplanned days', () => {
    expect(b.days.map((d) => d.date)).toEqual(Array.from({ length: 10 }, (_, i) => addDays('2027-03-01', i)));
    expect(dayTotals(b)).toEqual([1400000, 1400000, 1400000, 700000, 700000, 700000, 700000, 300000, 0, 0]);
  });

  it('averages over every trip day', () => {
    expect(b.averageDailyMinor).toBe(730000);
  });

  it('defect 5: adding an expense adds to the total', () => {
    const b2 = computeBudget({ ...base, expenses: [{ category: 'transport', amountMinor: 500000, date: null }] });
    expect(b2.totalMinor).toBe(7800000);
    expect(b2.categories.transport).toEqual({ totalMinor: 500000, estimateMinor: 0 });
  });

  it('keeps the estimate beside an expense while the estimate is on', () => {
    const b2 = computeBudget({ ...base, expenses: [{ category: 'accommodation', amountMinor: 100, date: null }] });
    expect(b2.categories.accommodation).toEqual({ totalMinor: 4000100, estimateMinor: 4000000 });
  });

  it('uses only the own figure when the estimate is off', () => {
    const b2 = computeBudget({
      ...base,
      estimateAccommodation: false,
      expenses: [{ category: 'accommodation', amountMinor: 2000000, date: null }],
    });
    expect(b2.totalMinor).toBe(5300000);
    expect(b2.categories.accommodation).toEqual({ totalMinor: 2000000, estimateMinor: 0 });
  });

  it('charges one food day to the last stop when no stop has a night', () => {
    const b2 = computeBudget({
      ...base,
      endDate: '2027-03-01',
      stops: [
        { id: 'a', nights: 0, dailyCostInr: 10000, activities: [] },
        { id: 'b', nights: 0, dailyCostInr: 5000, activities: [] },
      ],
    });
    expect(b2.categories.food.totalMinor).toBe(300000);
    expect(b2.categories.accommodation.totalMinor).toBe(0);
    expect(dayTotals(b2)).toEqual([300000]);
  });

  it('charges a final day visit its own food on the departure day', () => {
    const b2 = computeBudget({
      ...base,
      endDate: '2027-03-02',
      stops: [
        { id: 'a', nights: 1, dailyCostInr: 10000, activities: [] },
        { id: 'b', nights: 0, dailyCostInr: 5000, activities: [] },
      ],
    });
    expect(dayTotals(b2)).toEqual([1400000, 300000]);
  });

  it('defect 17: rounds a zero-decimal currency once per category, leftovers to the earliest days', () => {
    const b2 = computeBudget({
      ...base,
      currency: 'JPY',
      inrRate: 1.7,
      travellers: 1,
      endDate: '2027-03-04',
      stops: [{ id: 'a', nights: 3, dailyCostInr: 1, activities: [] }],
    });
    // accommodation 0.4 x 3 x 1.7 = 2.04; food 0.3 x 4 x 1.7 = 2.04
    expect(b2.categories.accommodation.totalMinor).toBe(2);
    expect(b2.categories.food.totalMinor).toBe(2);
    expect(dayTotals(b2)).toEqual([2, 2, 0, 0]);
    expect(b2.totalMinor).toBe(4);
  });

  it('charges nothing to a day visit between two nights', () => {
    const b2 = computeBudget({
      ...base,
      travellers: 1,
      endDate: '2027-03-03',
      stops: [
        { id: 'a', nights: 1, dailyCostInr: 1000, activities: [] },
        { id: 'b', nights: 0, dailyCostInr: 2000, activities: [] },
        { id: 'c', nights: 1, dailyCostInr: 3000, activities: [] },
      ],
    });
    expect(dayTotals(b2)).toEqual([70000, 210000, 90000]);
    expect(b2.totalMinor).toBe(370000);
  });

  it('counts only the nights inside the trip', () => {
    const b2 = computeBudget({ ...base, endDate: '2027-03-05' });
    expect(b2.categories.accommodation.totalMinor).toBe(2800000); // a 3 nights, b 1
    expect(sum(dayTotals(b2))).toBe(b2.totalMinor);
  });
});

describe('computeBudget activities and expenses', () => {
  it('multiplies per-person costs by travellers, not group costs', () => {
    const b = computeBudget({
      ...noEstimates,
      travellers: 3,
      stops: [
        {
          ...base.stops[0],
          activities: [
            { dayOffset: 1, costMinor: 100, costBasis: 'person' },
            { dayOffset: 3, costMinor: 1000, costBasis: 'group' },
          ],
        },
        { ...base.stops[1], activities: [{ dayOffset: 0, costMinor: 7, costBasis: 'group' }] },
      ],
    });
    expect(b.categories.activities).toEqual({ totalMinor: 1307, estimateMinor: 0 });
    expect(dayTotals(b)).toEqual([0, 300, 0, 1007, 0, 0, 0, 0, 0, 0]);
  });

  it('counts activities without a price, and adds nothing for them', () => {
    const b = computeBudget({
      ...noEstimates,
      stops: [{ ...base.stops[0], activities: [
        { dayOffset: 0, costMinor: null, costBasis: 'person' },
        { dayOffset: null, costMinor: null, costBasis: 'group' },
        { dayOffset: 0, costMinor: 0, costBasis: 'person' },
      ] }],
    });
    expect(b).toMatchObject({ totalMinor: 0, unscheduledMinor: 0, unpricedActivities: 2 });
  });

  it('counts an unscheduled activity in the total but on no day', () => {
    const b = computeBudget({
      ...noEstimates,
      stops: [{ ...base.stops[0], activities: [{ dayOffset: null, costMinor: 500, costBasis: 'group' }] }],
    });
    expect(b.totalMinor).toBe(500);
    expect(b.unscheduledMinor).toBe(500);
    expect(sum(dayTotals(b))).toBe(0);
  });

  it("treats an activity outside its stop's days as unscheduled", () => {
    const b = computeBudget({
      ...noEstimates,
      stops: [{ ...base.stops[0], activities: [{ dayOffset: 4, costMinor: 500, costBasis: 'group' }] }],
    });
    expect(b.unscheduledMinor).toBe(500);
    expect(sum(dayTotals(b))).toBe(0);
  });

  it('adds activity expenses to planned activities', () => {
    const b = computeBudget({
      ...noEstimates,
      stops: [{ ...base.stops[0], activities: [{ dayOffset: 0, costMinor: 500, costBasis: 'group' }] }],
      expenses: [{ category: 'activities', amountMinor: 200, date: '2027-03-02' }],
    });
    expect(b.categories.activities.totalMinor).toBe(700);
  });

  it('puts a dated expense on its day and splits undated ones together', () => {
    const b = computeBudget({
      ...noEstimates,
      endDate: '2027-03-03',
      stops: [],
      expenses: [
        { category: 'misc', amountMinor: 900, date: '2027-03-02' },
        { category: 'transport', amountMinor: 2, date: null },
        { category: 'food', amountMinor: 2, date: null },
      ],
    });
    expect(dayTotals(b)).toEqual([2, 901, 1]);
  });

  it('treats an expense dated outside the trip as undated', () => {
    const b = computeBudget({
      ...noEstimates,
      endDate: '2027-03-02',
      stops: [],
      expenses: [
        { category: 'misc', amountMinor: 100, date: '2027-02-28' },
        { category: 'misc', amountMinor: 100, date: '2027-03-03' },
      ],
    });
    expect(dayTotals(b)).toEqual([100, 100]);
  });

  it('puts everything on the only day of a one-day trip', () => {
    const b = computeBudget({
      ...base,
      endDate: '2027-03-01',
      stops: [
        { id: 'a', nights: 0, dailyCostInr: 1000, activities: [{ dayOffset: 0, costMinor: 50, costBasis: 'person' }] },
      ],
      expenses: [{ category: 'transport', amountMinor: 25, date: null }],
    });
    expect(dayTotals(b)).toEqual([b.totalMinor]);
    expect(b.totalMinor).toBe(60000 + 100 + 25);
    expect(b.averageDailyMinor).toBe(b.totalMinor);
  });

  it('reports what remains only when there is a target', () => {
    expect(computeBudget(base).remainingMinor).toBeNull();
    expect(computeBudget({ ...base, targetMinor: 8000000 }).remainingMinor).toBe(700000);
    expect(computeBudget({ ...base, targetMinor: 0 }).remainingMinor).toBe(-7300000);
  });
});

describe('computeBudget totals', () => {
  it('always has days + unscheduled = total = sum of categories', () => {
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const categories: Category[] = ['transport', 'accommodation', 'activities', 'food', 'misc'];
    const start = '2027-12-28';

    for (let i = 0; i < 200; i++) {
      const endDate = addDays(start, rand(15));
      const input: BudgetInput = {
        startDate: start,
        endDate,
        travellers: 1 + rand(5),
        currency: ['INR', 'JPY', 'USD', 'KRW'][rand(4)],
        inrRate: (1 + rand(100000)) / 30000,
        estimateAccommodation: rand(2) === 0,
        estimateFood: rand(2) === 0,
        targetMinor: null,
        stops: Array.from({ length: rand(5) }, (_, s) => ({
          id: String(s),
          nights: rand(6),
          dailyCostInr: rand(20000),
          activities: Array.from({ length: rand(4) }, () => ({
            dayOffset: rand(3) === 0 ? null : rand(7),
            costMinor: rand(100000),
            costBasis: rand(2) === 0 ? ('person' as const) : ('group' as const),
          })),
        })),
        expenses: Array.from({ length: rand(6) }, () => ({
          category: categories[rand(5)],
          amountMinor: rand(1000000),
          date: rand(2) === 0 ? null : addDays(start, rand(20) - 3),
        })),
      };
      const b = computeBudget(input);
      const label = JSON.stringify(input);
      expect(b.days, label).toHaveLength(nightsBetween(start, endDate) + 1);
      expect(sum(dayTotals(b)) + b.unscheduledMinor, label).toBe(b.totalMinor);
      expect(categorySum(b), label).toBe(b.totalMinor);
      for (const value of [b.totalMinor, b.unscheduledMinor, b.averageDailyMinor, ...dayTotals(b)]) {
        expect(Number.isInteger(value) && value >= 0, label).toBe(true);
      }
    }
  });
});

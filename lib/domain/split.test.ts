import { describe, expect, it } from 'vitest';
import { balancesByCurrency, equalShares, fewestPayments, type Balance } from './split';

/** What is left of the balances once the payments are made. */
function after(balances: Balance[], payments: ReturnType<typeof fewestPayments>) {
  const left = new Map(balances.map(({ personId, minor }) => [personId, minor]));
  for (const { fromId, toId, amountMinor } of payments) {
    expect(amountMinor).toBeGreaterThan(0);
    left.set(fromId, left.get(fromId)! + amountMinor);
    left.set(toId, left.get(toId)! - amountMinor);
  }
  return [...left.values()].filter((minor) => minor !== 0);
}
const balances = (...amounts: number[]): Balance[] => amounts.map((minor, i) => ({ personId: `p${String(i).padStart(2, '0')}`, minor }));

describe('equal shares', () => {
  it('add up to the amount, leftover units going to the first ids, whatever order they come in', () => {
    expect(equalShares(100, ['c', 'a', 'b'])).toEqual([
      { personId: 'a', shareMinor: 34 },
      { personId: 'b', shareMinor: 33 },
      { personId: 'c', shareMinor: 33 },
    ]);
    expect(equalShares(2, ['a', 'b', 'c']).map((each) => each.shareMinor)).toEqual([1, 1, 0]);
    for (const amount of [1, 7, 999, 1_000_000_000_000]) {
      for (let count = 1; count <= 20; count++) {
        const ids = Array.from({ length: count }, (_, i) => `p${i}`);
        expect(equalShares(amount, ids).reduce((sum, each) => sum + each.shareMinor, 0)).toBe(amount);
      }
    }
  });
});

describe('balances', () => {
  const expense = (currency: string, paidBy: string, shares: Record<string, number>) => ({
    currency,
    paidBy,
    amountMinor: Object.values(shares).reduce((sum, each) => sum + each, 0),
    shares: Object.entries(shares).map(([personId, shareMinor]) => ({ personId, shareMinor })),
  });

  it('are kept per currency, never converted, with what was paid back counted', () => {
    const expenses = [expense('INR', 'a', { a: 50, b: 50 }), expense('EUR', 'b', { a: 30, b: 0 }), expense('INR', 'b', { a: 10 })];
    expect(balancesByCurrency(expenses, [])).toEqual([
      { currency: 'EUR', balances: [{ personId: 'a', minor: -30 }, { personId: 'b', minor: 30 }] },
      { currency: 'INR', balances: [{ personId: 'a', minor: 40 }, { personId: 'b', minor: -40 }] },
    ]);
    const paid = [{ currency: 'INR', fromId: 'b', toId: 'a', amountMinor: 40 }];
    expect(balancesByCurrency(expenses, paid).map((each) => each.currency)).toEqual(['EUR']);
  });

  it('leave out a currency in which nobody owes anything', () => {
    expect(balancesByCurrency([expense('INR', 'a', { a: 50 })], [])).toEqual([]);
  });
});

describe('fewest payments', () => {
  it('pays groups that cancel out among themselves, where taking the largest first would not', () => {
    // Greedy over everyone needs 5; {7, -7} and {5, 4, -6, -3} need 1 + 3.
    const owing = balances(7, 5, 4, -7, -6, -3);
    const payments = fewestPayments(owing);
    expect(payments).toHaveLength(4);
    expect(after(owing, payments)).toEqual([]);
  });

  it('is empty when nobody owes', () => {
    expect(fewestPayments([])).toEqual([]);
    expect(fewestPayments(balances(0, 0))).toEqual([]);
  });

  it('gives the same answer whatever the order', () => {
    const owing = balances(10, 10, -10, -10);
    expect(fewestPayments([...owing].reverse())).toEqual(fewestPayments(owing));
  });

  it('settles everything exactly, also for very many people and very large amounts', () => {
    for (const count of [2, 9, 16, 17, 40]) {
      const amounts = Array.from({ length: count - 1 }, (_, i) => (i % 2 ? -1 : 1) * (1_000_000_000_000 + i * 7919));
      const owing = balances(...amounts, -amounts.reduce((sum, each) => sum + each, 0));
      const payments = fewestPayments(owing);
      expect(after(owing, payments)).toEqual([]);
      expect(payments.length).toBeLessThan(count);
    }
  });
});

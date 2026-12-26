import { splitEvenly } from './money';

// Sharing costs between people. Every amount is in whole minor units of its own
// currency, and amounts of different currencies are never added or converted:
// each currency has its own balances and is settled in itself.

export interface Share {
  personId: string;
  shareMinor: number;
}

export interface Payment {
  fromId: string;
  toId: string;
  amountMinor: number;
}

/** What a person is owed; below zero, what they owe. */
export interface Balance {
  personId: string;
  minor: number;
}

/** Up to this many people, the fewest payments are found exactly. It doubles the work with each one. */
const EXACT_PEOPLE = 16;

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Equal parts that add up to the amount. What is left over goes, one unit each, to the first ids. */
export function equalShares(amountMinor: number, personIds: string[]): Share[] {
  const parts = splitEvenly(amountMinor, personIds.length);
  return [...personIds].sort(byText).map((personId, i) => ({ personId, shareMinor: parts[i] }));
}

/** Who is owed what, per currency. People and currencies with nothing open are left out. */
export function balancesByCurrency(
  expenses: { currency: string; paidBy: string; amountMinor: number; shares: Share[] }[],
  payments: (Payment & { currency: string })[],
): { currency: string; balances: Balance[] }[] {
  const all = new Map<string, Map<string, number>>();
  const add = (currency: string, personId: string, minor: number) => {
    const people = all.get(currency) ?? new Map<string, number>();
    all.set(currency, people.set(personId, (people.get(personId) ?? 0) + minor));
  };
  for (const { currency, paidBy, amountMinor, shares } of expenses) {
    add(currency, paidBy, amountMinor);
    for (const { personId, shareMinor } of shares) add(currency, personId, -shareMinor);
  }
  for (const { currency, fromId, toId, amountMinor } of payments) {
    add(currency, fromId, amountMinor);
    add(currency, toId, -amountMinor);
  }
  return [...all]
    .sort(([a], [b]) => byText(a, b))
    .map(([currency, people]) => ({
      currency,
      balances: [...people]
        .filter(([, minor]) => minor !== 0)
        .sort(([a], [b]) => byText(a, b))
        .map(([personId, minor]) => ({ personId, minor })),
    }))
    .filter(({ balances }) => balances.length > 0);
}

/**
 * Payments that bring every balance to zero, for balances that add up to zero.
 * They are as few as can be: people whose balances cancel out among themselves
 * are settled among themselves. Beyond `EXACT_PEOPLE` there is at most one
 * payment fewer than there are people, which may not be the fewest.
 */
export function fewestPayments(balances: Balance[]): Payment[] {
  const open = balances.filter(({ minor }) => minor !== 0).sort((a, b) => byText(a.personId, b.personId));
  const groups = open.length <= EXACT_PEOPLE ? cancellingGroups(open) : [open];
  return groups.flatMap(settle);
}

/** Splits the people into as many groups as possible whose balances add up to zero. */
function cancellingGroups(open: Balance[]): Balance[][] {
  const masks = 1 << open.length;
  const sums = new Array<number>(masks).fill(0);
  /** The most groups that can be closed with the people of a mask, adding them one at a time. */
  const most = new Uint8Array(masks);
  const last = new Uint8Array(masks);
  for (let mask = 1; mask < masks; mask++) {
    for (let i = 0; i < open.length; i++) {
      const without = mask & ~(1 << i);
      if (without === mask) continue;
      sums[mask] = sums[without] + open[i].minor;
      if (most[without] >= most[mask]) {
        most[mask] = most[without];
        last[mask] = i;
      }
    }
    if (sums[mask] === 0) most[mask]++;
  }

  const groups: Balance[][] = [];
  for (let mask = masks - 1; mask > 0; mask &= ~(1 << last[mask])) {
    // Going back through the people, a new group starts wherever those left cancel out.
    if (sums[mask] === 0) groups.push([]);
    groups[groups.length - 1].push(open[last[mask]]);
  }
  return groups;
}

/** The one who owes most pays the one who is owed most, until nothing is left: at most people - 1 payments. */
function settle(group: Balance[]): Payment[] {
  const left = group.map((each) => ({ ...each }));
  const payments: Payment[] = [];
  for (;;) {
    left.sort((a, b) => b.minor - a.minor || byText(a.personId, b.personId));
    const to = left[0];
    const from = left[left.length - 1];
    if (!to || to.minor <= 0 || from.minor >= 0) return payments;
    const amountMinor = Math.min(to.minor, -from.minor);
    to.minor -= amountMinor;
    from.minor += amountMinor;
    payments.push({ fromId: from.personId, toId: to.personId, amountMinor });
  }
}

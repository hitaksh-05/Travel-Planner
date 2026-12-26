import { and, eq } from 'drizzle-orm';
import { balancesByCurrency, equalShares, fewestPayments, type Share } from '@/lib/domain/split';
import type { SplitView } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { splitExpenses, splitPayments } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { isId } from '../inputs';
import { asMember, requireTrip } from '../trips/mutate';
import type { TripRow } from '../trips/queries';
import { readTogether } from '../trips/view';
import { addEvent, findCost, findCosts, findEvents, findNames, findPayments, memberIds, replaceShares } from './queries';
import { MAX_PAYMENTS, MAX_SHARED_COSTS, type CostChange, type NewCost, type NewPayment } from './schemas';

// Costs that members share. They are no part of the plan or its budget, so they
// leave the trip's version alone. Each cost has a version of its own instead,
// and `asMember` lets one change at a time work on a trip.

type Trip = Pick<TripRow, 'id' | 'role'>;

export function getSplit(userId: string, tripId: string): Promise<SplitView> {
  return readTogether(async (tx) => loadSplit(tx, userId, await requireTrip(tx, userId, tripId)));
}

export function addCost(userId: string, tripId: string, input: NewCost): Promise<SplitView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const { clientToken, split, ...cost } = input;
    const sent = await tx.$count(
      splitExpenses,
      and(eq(splitExpenses.tripId, tripId), eq(splitExpenses.clientToken, clientToken)),
    );
    if (sent === 0) {
      if ((await tx.$count(splitExpenses, eq(splitExpenses.tripId, tripId))) >= MAX_SHARED_COSTS) {
        throw new AppError('LIMIT_REACHED', { max: MAX_SHARED_COSTS });
      }
      const shares = sharesOf(cost.amountMinor, split);
      requirePeople(cost.paidBy, shares, await memberIds(tx, tripId));
      const [{ id }] = await tx
        .insert(splitExpenses)
        .values({ ...cost, tripId, clientToken, isEqual: split.kind === 'equal', createdBy: userId })
        .returning({ id: splitExpenses.id });
      await replaceShares(tx, id, shares);
      const { title, amountMinor, currency } = cost;
      await addEvent(tx, { tripId, kind: 'added', actorId: userId, title, amountMinor, currency });
    }
    return loadSplit(tx, userId, trip);
  });
}

export function changeCost(userId: string, tripId: string, expenseId: string, input: CostChange): Promise<SplitView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const { version, split, ...cost } = input;
    const before = await requireCost(tx, userId, trip, expenseId, version);
    const shares = sharesOf(cost.amountMinor, split);
    // Those who have left can stay in what already names them.
    const allowed = new Set([...(await memberIds(tx, tripId)), before.paidBy, ...before.personIds]);
    requirePeople(cost.paidBy, shares, allowed);
    await tx
      .update(splitExpenses)
      .set({ ...cost, isEqual: split.kind === 'equal', version: before.version + 1 })
      .where(eq(splitExpenses.id, before.id));
    await replaceShares(tx, before.id, shares);
    const { title, amountMinor, currency } = cost;
    await addEvent(tx, {
      tripId,
      kind: 'changed',
      actorId: userId,
      title,
      amountMinor,
      currency,
      oldAmountMinor: before.amountMinor,
      oldCurrency: before.currency,
    });
    return loadSplit(tx, userId, trip);
  });
}

export function removeCost(userId: string, tripId: string, expenseId: string, version: number): Promise<SplitView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const { id, title, amountMinor, currency } = await requireCost(tx, userId, trip, expenseId, version);
    await tx.delete(splitExpenses).where(eq(splitExpenses.id, id));
    await addEvent(tx, { tripId, kind: 'removed', actorId: userId, title, amountMinor, currency });
    return loadSplit(tx, userId, trip);
  });
}

export function addPayment(userId: string, tripId: string, input: NewPayment): Promise<SplitView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const { clientToken, fromId, toId, amountMinor, currency, fromMinor, toMinor } = input;
    if (!isBetween(userId, trip, fromId, toId)) throw new AppError('FORBIDDEN');
    const sent = await tx.$count(
      splitPayments,
      and(eq(splitPayments.tripId, tripId), eq(splitPayments.clientToken, clientToken)),
    );
    if (sent === 0) {
      if ((await tx.$count(splitPayments, eq(splitPayments.tripId, tripId))) >= MAX_PAYMENTS) {
        throw new AppError('LIMIT_REACHED', { max: MAX_PAYMENTS });
      }
      const open = balancesByCurrency(await findCosts(tx, tripId), await findPayments(tx, tripId)).find(
        (each) => each.currency === currency,
      );
      const of = (personId: string) => open?.balances.find((each) => each.personId === personId)?.minor ?? 0;
      // Someone else may have recorded it, or added a cost, since this person looked.
      if (of(fromId) !== fromMinor || of(toId) !== toMinor) throw new AppError('STALE_VERSION');
      if (amountMinor > Math.min(-fromMinor, toMinor)) badInput([{ path: 'amountMinor', code: 'more_than_owed' }]);
      const payment = { tripId, fromId, toId, amountMinor, currency };
      await tx.insert(splitPayments).values({ ...payment, clientToken, createdBy: userId });
      await addEvent(tx, { ...payment, kind: 'paid', actorId: userId });
    }
    return loadSplit(tx, userId, trip);
  });
}

export function removePayment(userId: string, tripId: string, paymentId: string): Promise<SplitView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const [payment] = isId(paymentId)
      ? await tx
          .select()
          .from(splitPayments)
          .where(and(eq(splitPayments.tripId, tripId), eq(splitPayments.id, paymentId)))
      : [];
    if (!payment) throw new AppError('NOT_FOUND');
    const { id, createdBy, fromId, toId, amountMinor, currency } = payment;
    if (createdBy !== userId && !isBetween(userId, trip, fromId, toId)) throw new AppError('FORBIDDEN');
    await tx.delete(splitPayments).where(eq(splitPayments.id, id));
    await addEvent(tx, { tripId, kind: 'unpaid', actorId: userId, amountMinor, currency, fromId, toId });
    return loadSplit(tx, userId, trip);
  });
}

async function loadSplit(tx: Tx, userId: string, trip: Trip): Promise<SplitView> {
  const costs = await findCosts(tx, trip.id);
  const payments = await findPayments(tx, trip.id);
  const events = await findEvents(tx, trip.id);
  const members = await memberIds(tx, trip.id);
  const named = new Set([
    ...members,
    ...costs.flatMap((cost) => [cost.paidBy, cost.createdBy, ...cost.shares.map(({ personId }) => personId)]),
    ...payments.flatMap(({ fromId, toId }) => [fromId, toId]),
    ...events.flatMap(({ actorId, fromId, toId }) => [actorId, ...(fromId && toId ? [fromId, toId] : [])]),
  ]);
  const names = await findNames(tx, [...named]);
  const people = [...named]
    .map((id) => ({ id, name: names.get(id) ?? null, member: members.has(id) }))
    .sort((a, b) => Number(b.member) - Number(a.member) || (a.name ?? '').localeCompare(b.name ?? '') || a.id.localeCompare(b.id));

  return {
    people,
    expenses: costs.map((cost) => ({
      id: cost.id,
      title: cost.title,
      amountMinor: cost.amountMinor,
      currency: cost.currency,
      paidBy: cost.paidBy,
      equal: cost.isEqual,
      shares: cost.shares,
      addedBy: cost.createdBy,
      createdAt: cost.createdAt.toISOString(),
      version: cost.version,
      editable: mayChange(userId, trip, cost.createdBy),
    })),
    balances: balancesByCurrency(costs, payments).map(({ currency, balances }) => ({
      currency,
      balances,
      payments: fewestPayments(balances).map((each) => ({
        ...each,
        recordable: isBetween(userId, trip, each.fromId, each.toId),
      })),
    })),
    payments: payments.map(({ id, fromId, toId, amountMinor, currency, createdBy, createdAt }) => ({
      id,
      fromId,
      toId,
      amountMinor,
      currency,
      createdAt: createdAt.toISOString(),
      removable: createdBy === userId || isBetween(userId, trip, fromId, toId),
    })),
    log: events.map(({ tripId: _, createdAt, ...event }) => ({ ...event, createdAt: createdAt.toISOString() })),
  };
}

/** A cost belongs to whoever added it; those who can edit the trip can also change it. */
const mayChange = (userId: string, trip: Trip, addedBy: string) => addedBy === userId || trip.role !== 'viewer';

/** A payment is for the two people in it; those who can edit the trip can also record it. */
const isBetween = (userId: string, trip: Trip, fromId: string, toId: string) =>
  trip.role !== 'viewer' || userId === fromId || userId === toId;

async function requireCost(tx: Tx, userId: string, trip: Trip, id: string, version: number) {
  const cost = isId(id) ? await findCost(tx, trip.id, id) : undefined;
  if (!cost) throw new AppError('NOT_FOUND');
  if (!mayChange(userId, trip, cost.createdBy)) throw new AppError('FORBIDDEN');
  if (cost.version !== version) throw new AppError('STALE_VERSION');
  return cost;
}

function sharesOf(amountMinor: number, split: NewCost['split']): Share[] {
  return split.kind === 'equal' ? equalShares(amountMinor, split.personIds) : split.shares;
}

function requirePeople(paidBy: string, shares: Share[], allowed: Set<string>): void {
  if (!allowed.has(paidBy)) badInput([{ path: 'paidBy', code: 'not_on_trip' }]);
  if (shares.some(({ personId }) => !allowed.has(personId))) badInput([{ path: 'split', code: 'not_on_trip' }]);
}

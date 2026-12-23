import type { ConfirmDetails, TripRole, TripView } from '@/lib/domain/types';
import { getDb, type Tx } from '../db/client';
import { AppError } from '../errors';
import { isId } from '../inputs';
import { findTrip, updateTripRow, type TripRow } from './queries';
import { loadTripView } from './view';

type Need = 'edit' | 'own';
const ALLOWED: Record<Need, TripRole[]> = { edit: ['owner', 'editor'], own: ['owner'] };

/**
 * Changes a trip as one step. Checks access and version, runs `fn`, raises the
 * version and returns the new trip. If `fn` throws, nothing it did is kept.
 */
export function mutateTrip(
  userId: string,
  tripId: string,
  version: number,
  need: Need,
  fn: (tx: Tx, trip: TripRow) => Promise<void>,
): Promise<TripView> {
  return getDb().transaction(async (tx) => {
    const trip = await lockTrip(tx, userId, tripId, version, need);
    await fn(tx, trip);
    await updateTripRow(tx, tripId, { version: trip.version + 1 });
    return loadTripView(tx, await requireTrip(tx, userId, tripId));
  });
}

/** Lets one change at a time work on the trip, until the transaction ends. */
export async function lockTrip(
  tx: Tx,
  userId: string,
  tripId: string,
  version: number,
  need: Need,
): Promise<TripRow> {
  const trip = await requireTrip(tx, userId, tripId, true);
  if (!ALLOWED[need].includes(trip.role)) throw new AppError('FORBIDDEN');
  if (trip.version !== version) throw new AppError('STALE_VERSION', { trip: await loadTripView(tx, trip) });
  return trip;
}

/** NOT_FOUND both for trips that do not exist and for those of other people. */
export async function requireTrip(tx: Tx, userId: string, tripId: string, lock = false): Promise<TripRow> {
  const trip = isId(tripId) ? await findTrip(tx, userId, tripId, lock) : undefined;
  if (!trip) throw new AppError('NOT_FOUND');
  return trip;
}

/**
 * Stops a change until the traveller agrees to what else it does. It may be
 * called after making the change, because throwing undoes the transaction.
 */
export function requireConfirm(confirm: boolean | undefined, details: ConfirmDetails): void {
  if (!confirm) throw new AppError('CONFIRM_REQUIRED', details);
}

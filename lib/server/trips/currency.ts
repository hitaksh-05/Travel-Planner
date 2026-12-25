import { convertMinor, MAX_AMOUNT } from '@/lib/domain/money';
import type { TripView } from '@/lib/domain/types';
import { badInput } from '../http';
import { latestRateBetween } from '../rates/service';
import { convertLegCosts } from './legs';
import { convertAmounts } from './moneyQueries';
import { mutateTrip } from './mutate';
import { updateTripRow } from './queries';
import type { CurrencyChange } from './schemas';

/**
 * Converts every amount once at the latest rate. Choosing the currency the trip
 * already has changes nothing, not even the stored rate.
 */
export function changeCurrency(userId: string, tripId: string, input: CurrencyChange): Promise<TripView> {
  const { version, currency } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    if (currency === trip.currency) return;
    const { rate, inrRate } = await latestRateBetween(tx, trip.currency, currency);
    const convert = (minor: number) => {
      const converted = convertMinor(minor, trip.currency, currency, rate);
      return converted <= MAX_AMOUNT ? converted : badInput([{ path: 'currency', code: 'amount_too_big' }]);
    };
    const targetMinor = trip.targetMinor === null ? null : convert(trip.targetMinor);
    await updateTripRow(tx, tripId, { currency, inrRate, targetMinor });
    await convertAmounts(tx, tripId, convert);
    await convertLegCosts(tx, tripId);
  });
}

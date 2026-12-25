import { useTranslations } from 'next-intl';
import { legNames } from '@/lib/client/tripEdits';
import type { TripView } from '@/lib/domain/types';
import { isTravel, useLegText } from './legText';

/** The way to a stop, for reading only. */
export function LegLine({ trip, toStopId }: { trip: TripView; toStopId: string }) {
  const t = useTranslations('trip.leg');
  const text = useLegText(trip.currency);
  const leg = trip.legs.find((each) => each.toStopId === toStopId);
  if (!leg || !isTravel(trip, leg)) return null;
  return <p className="text-xs text-[var(--text-secondary)]">{t('line', { ...legNames(trip, leg), way: text(leg) })}</p>;
}

import { useTranslations } from 'next-intl';
import { useFormats } from '@/lib/client/useFormats';
import type { LegView, LocalMoment } from '@/lib/domain/travel';
import type { TripView } from '@/lib/domain/types';

/** False between two stops in the same city, where there is no way to go. */
export function isTravel({ stops }: TripView, { fromStopId, toStopId }: LegView): boolean {
  const cityOf = (id: string) => stops.find((stop) => stop.id === id)?.city.key;
  return cityOf(fromStopId) !== cityOf(toStopId);
}

/** How long a leg takes and when it is. An estimate always says that it is one, and is left out once the times are known. */
export function useLegTime(): (leg: LegView) => string {
  const { formatDate, formatDuration } = useFormats();
  const t = useTranslations('trip.leg');
  const inWords = ({ date, time }: LocalMoment) => `${formatDate(date, 'day')}, ${time}`;
  return ({ depart, arrive, minutes, estimatedMinutes }) => {
    if (depart && arrive) {
      const times = t('times', { depart: inWords(depart), arrive: inWords(arrive) });
      return minutes === null ? times : `${formatDuration(minutes)} · ${times}`;
    }
    const estimate = estimatedMinutes === null ? t('noEstimate') : t('estimate', { duration: formatDuration(estimatedMinutes) });
    if (depart) return `${estimate} · ${t('departs', { depart: inWords(depart) })}`;
    return arrive ? `${estimate} · ${t('arrives', { arrive: inWords(arrive) })}` : estimate;
  };
}

/** All of a leg in one line, such as `Train, about 5 hr (rough estimate) · €80`. */
export function useLegText(currency: string): (leg: LegView) => string {
  const { formatMoney } = useFormats();
  const t = useTranslations('trip.leg');
  const time = useLegTime();
  return (leg) => {
    const cost = leg.costMinor === null ? '' : ` · ${formatMoney(leg.costMinor, currency)}`;
    return `${t(`modes.${leg.mode}`)}, ${time(leg)}${cost}`;
  };
}

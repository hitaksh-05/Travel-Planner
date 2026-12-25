import { useTranslations } from 'next-intl';
import { useFormats } from '@/lib/client/useFormats';
import type { Outline } from '@/lib/client/offline';
import { nightsBetween } from '@/lib/domain/dates';
import type { PlannedActivity, TripView } from '@/lib/domain/types';
import { datesOf, useDateName } from './days';
import { isTravel, useLegText } from './legText';

/**
 * A trip in ready-made texts, for reading without a connection. It holds what is
 * shown there and nothing else: no share key, no other people, no private budget.
 */
export function useOutline(trip: TripView): () => Outline {
  const t = useTranslations('trip.offline');
  const all = useTranslations();
  const { formatDate, formatMoney, formatDuration } = useFormats();
  const dateName = useDateName(trip);
  const legText = useLegText(trip.currency);
  const money = (minor: number) => formatMoney(minor, trip.currency);

  const activity = ({ name, startTime, durationMin, costMinor, costBasis, note }: PlannedActivity): [string, string] => [
    startTime ? `${startTime} ${name}` : name,
    [
      durationMin === null ? '' : formatDuration(durationMin),
      // An unknown price is left out, never shown as free.
      costMinor === null ? '' : t(costBasis, { amount: money(costMinor) }),
      note,
    ].filter(Boolean).join(' · '),
  ];

  return () => {
    const { id, title, note, startDate, endDate, stops, legs, expenses, budget } = trip;
    const sections: Outline['sections'] = datesOf(trip).map(({ date, places }) => ({
      title: [dateName(date), places.map(({ stop }) => stop.city.name).join(' → ')].filter(Boolean).join(' · '),
      rows: places.flatMap(({ activities }) => activities.map(activity)),
    }));
    for (const { city, activities } of stops) {
      const rows = activities.filter(({ dayOffset }) => dayOffset === null).map(activity);
      if (rows.length > 0) sections.push({ title: t('unscheduled', { city: city.name }), rows });
    }
    const travel = legs.filter((leg) => isTravel(trip, leg)).map((leg): [string, string] => {
      const cities = [leg.fromStopId, leg.toStopId].map((stopId) => stops.find((stop) => stop.id === stopId)?.city.name);
      return [cities.join(' → '), legText(leg)];
    });
    if (travel.length > 0) sections.push({ title: t('travel'), rows: travel });
    if (expenses.length > 0) {
      sections.push({
        title: t('expenses'),
        rows: expenses.map(({ title, amountMinor, date }) => [title, [money(amountMinor), date && formatDate(date, 'day')].filter(Boolean).join(' · ')]),
      });
    }
    const summary = [
      `${formatDate(startDate, 'date')} – ${formatDate(endDate, 'date')} · ${all('common.nights', { count: nightsBetween(startDate, endDate) })} · ${all('common.travellers', { count: trip.travellers })}`,
      t('total', { amount: money(budget.totalMinor) }),
      budget.unpricedActivities > 0 ? all('unpriced', { count: budget.unpricedActivities }) : '',
      note,
    ].filter(Boolean);
    return { id, title, summary, sections };
  };
}

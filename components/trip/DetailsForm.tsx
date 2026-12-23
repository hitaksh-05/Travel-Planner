import { useTranslations } from 'next-intl';
import { readTripValues, TripFields, type TripValues } from '@/components/trips/TripFields';
import { changedFields } from '@/lib/client/changedFields';
import { moneyInput } from '@/lib/client/format';
import { changeDetails } from '@/lib/client/tripEdits';
import { useForm } from '@/lib/client/useForm';
import { useTyped } from '@/lib/client/useTyped';
import type { TripView } from '@/lib/domain/types';
import { FormEnd } from './FormEnd';
import type { TabProps } from './TripPage';

export const detailsDraft = (tripId: string) => `trip-details:${tripId}`;

/** Everything about a trip that is not in its route. The currency changes amounts, so it has a place of its own. */
export function DetailsForm({ me, trip, edit, onClose }: TabProps & { onClose(): void }) {
  const t = useTranslations('trip');
  const { values, change, start, restored } = useTyped(me.id, detailsDraft(trip.id), valuesOf(trip));
  const { currency } = trip;
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const changes = changedFields(readTripValues(start, currency), readTripValues(values, currency));
    const outcome = Object.keys(changes).length > 0 ? await edit.submit(changeDetails(changes)) : 'saved';
    if (outcome !== 'declined') onClose();
  });
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {restored && <p role="status" className="field-hint">{t('restored')}</p>}
      <TripFields values={values} change={change} fields={fields} />
      <FormEnd busy={busy} error={error} onCancel={onClose} />
    </form>
  );
}

function valuesOf(trip: TripView): TripValues {
  const { title, startDate, endDate, travellers, targetMinor, note, coverUrl, currency } = trip;
  return {
    title,
    startDate,
    endDate,
    travellers: String(travellers),
    target: targetMinor === null ? '' : moneyInput(targetMinor, currency),
    note,
    coverUrl: coverUrl ?? '',
  };
}

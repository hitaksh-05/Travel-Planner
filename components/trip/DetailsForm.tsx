import { readTripValues, TripFields, type TripValues } from '@/components/trips/TripFields';
import { moneyInput } from '@/lib/client/format';
import { changeDetails } from '@/lib/client/tripEdits';
import { useForm } from '@/lib/client/useForm';
import { useTripForm } from '@/lib/client/useTripForm';
import type { TripView } from '@/lib/domain/types';
import { FormEnd } from './FormEnd';
import { FormNotes } from './FormNotes';
import type { TabProps } from './TripPage';

export const detailsDraft = (tripId: string) => `trip-details:${tripId}`;

/** Everything about a trip that is not in its route. The currency changes amounts, so it has a place of its own. */
export function DetailsForm({ onClose, ...props }: TabProps & { onClose(): void }) {
  const { trip } = props;
  const form = useTripForm(props, detailsDraft(trip.id), valuesOf(trip), 'target');
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const changes = form.changed((values) => readTripValues(values, values.currency));
    const outcome = Object.keys(changes).length > 0 ? await form.submit(changeDetails(changes, form.currency)) : 'saved';
    if (outcome !== 'declined') onClose();
  });
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <FormNotes form={form} trip={trip} />
      <TripFields values={form.values} change={form.change} fields={fields} currency={form.currency} />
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

import { useTranslations } from 'next-intl';
import { Confirm } from '@/components/ui/Confirm';
import type { TripEditor } from '@/lib/client/useTripEdit';
import type { ConfirmDetails, TripView } from '@/lib/domain/types';

/** Asks about what a change would also do, with the exact numbers. */
export default function ConfirmEdit({ details, trip, edit }: { details: ConfirmDetails; trip: TripView; edit: TripEditor }) {
  const t = useTranslations('trip.confirm');
  const { title, action, danger } = {
    extend: { title: t('extendTitle'), action: t('extend'), danger: false },
    shorten: { title: t('shortenTitle'), action: t('shorten'), danger: false },
    unschedule: { title: t('unscheduleTitle'), action: t('shorten'), danger: false },
    removeStop: { title: `${edit.asking}?`, action: t('removeStop'), danger: true },
    dropLegs: { title: `${edit.asking}?`, action: t('shorten'), danger: true },
  }[details.kind];
  const nameOf = (id: string) => trip.stops.find((stop) => stop.id === id)?.city.name ?? '';
  return (
    <Confirm
      title={title}
      action={action}
      busyText={action}
      danger={danger}
      run={async () => edit.accept()}
      // Also called after `run`, when there is nothing left to decline.
      onClose={edit.decline}
    >
      {details.kind === 'extend' && <p>{t('extendText', { count: details.nights })}</p>}
      {details.kind === 'shorten' && (
        <>
          <p>{t('shortenText')}</p>
          <ul className="list-disc pl-5 space-y-1">
            {details.stops.map(({ id, from, to }) => (
              <li key={id}>{t('shorterStop', { city: nameOf(id), from, to })}</li>
            ))}
          </ul>
          {details.unscheduled > 0 && <p>{t('unscheduled', { count: details.unscheduled })}</p>}
        </>
      )}
      {details.kind === 'unschedule' && <p>{t('unscheduled', { count: details.count })}</p>}
      {details.kind === 'removeStop' && (
        <>
          <p>{t('removeStopText', { count: details.activities })}</p>
          {details.legs && <p>{t('dropLegsText', { count: details.legs })}</p>}
        </>
      )}
      {details.kind === 'dropLegs' && <p>{t('dropLegsText', { count: details.count })}</p>}
    </Confirm>
  );
}

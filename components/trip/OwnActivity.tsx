import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { addActivity } from '@/lib/client/tripEdits';
import { useForm } from '@/lib/client/useForm';
import { useTyped } from '@/lib/client/useTyped';
import type { PickerProps } from './Activities';
import { ActivityFields, NO_VALUES, readActivityValues } from './ActivityFields';
import { useDayName } from './days';
import { FormEnd } from './FormEnd';

export const ownDraft = (stopId: string) => `own-activity:${stopId}`;

/** `first`: the city has no listed activities, so this is the way to add some and the form is always open. */
export function OwnActivity({ first, startsOpen, ...props }: PickerProps & { first: boolean; startsOpen: boolean }) {
  const t = useTranslations('trip.pick');
  const [open, setOpen] = useState(startsOpen);
  // A new form for each activity.
  const [added, setAdded] = useState(0);
  const { city } = props.stop;
  return (
    <Panel title={t('own')}>
      <p className="text-sm text-[var(--text-muted)]">{first ? t('noneListed', { city: city.name }) : t('ownText')}</p>
      {open || first ? (
        <OwnForm
          key={added}
          {...props}
          onAdded={() => {
            setOpen(false);
            setAdded(added + 1);
          }}
          onCancel={first ? undefined : () => setOpen(false)}
        />
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" aria-hidden /> {t('own')}
        </Button>
      )}
    </Panel>
  );
}

function OwnForm({ me, trip, edit, stop, day, onAdded, onCancel }: PickerProps & { onAdded(): void; onCancel?(): void }) {
  const t = useTranslations('trip');
  const dayName = useDayName(trip);
  const showStatus = useStatus();
  const { values, change, restored } = useTyped(me.id, ownDraft(stop.id), NO_VALUES);
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const details = { ...readActivityValues(values, trip.currency), dayOffset: day };
    const name = values.name.trim();
    if ((await edit.submit(addActivity(stop, name, details))) === 'saved') {
      showStatus(t('pick.added', { name, day: dayName(stop, day) }));
    }
    onAdded();
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {restored && <p role="status" className="field-hint">{t('restored')}</p>}
      <ActivityFields values={values} change={change} fields={fields} currency={trip.currency} own />
      <p className="text-sm text-[var(--text-secondary)]">{t('pick.goesTo', { city: stop.city.name, day: dayName(stop, day) })}</p>
      <FormEnd busy={busy} error={error ?? fields.dayOffset ?? null} action={t('pick.addOwn')} onCancel={onCancel} />
    </form>
  );
}

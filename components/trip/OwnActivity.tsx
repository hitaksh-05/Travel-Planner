import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { addActivity } from '@/lib/client/tripEdits';
import { useForm } from '@/lib/client/useForm';
import { useTripForm } from '@/lib/client/useTripForm';
import type { PickerProps } from './Activities';
import { ActivityFields, NO_VALUES, readActivityValues } from './ActivityFields';
import { useDayName } from './days';
import { FormEnd } from './FormEnd';
import { FormNotes } from './FormNotes';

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

function OwnForm({ onAdded, onCancel, ...props }: PickerProps & { onAdded(): void; onCancel?(): void }) {
  const { trip, stop, day } = props;
  const t = useTranslations('trip');
  const dayName = useDayName(trip);
  const showStatus = useStatus();
  const form = useTripForm(props, ownDraft(stop.id), NO_VALUES, 'cost');
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const details = { ...readActivityValues(form.values), dayOffset: day };
    const name = details.name.trim();
    if ((await form.submit(addActivity(stop, name, details, form.currency))) === 'saved') {
      showStatus(t('pick.added', { name, day: dayName(stop, day) }));
    }
    onAdded();
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormNotes form={form} trip={trip} />
      <ActivityFields values={form.values} change={form.change} fields={fields} currency={form.currency} own />
      <p className="text-sm text-[var(--text-secondary)]">{t('pick.goesTo', { city: stop.city.name, day: dayName(stop, day) })}</p>
      <FormEnd busy={busy} error={error ?? fields.dayOffset ?? null} action={t('pick.addOwn')} onCancel={onCancel} />
    </form>
  );
}

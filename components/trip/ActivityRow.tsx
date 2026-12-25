import { Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Confirm } from '@/components/ui/Confirm';
import { useFormats } from '@/lib/client/useFormats';
import { changeActivity, moveStep, moveToDay, removeActivity } from '@/lib/client/tripEdits';
import { useForm } from '@/lib/client/useForm';
import { useTripForm } from '@/lib/client/useTripForm';
import { hasTyped } from '@/lib/client/useTyped';
import type { PlannedActivity, StopView } from '@/lib/domain/types';
import { ActivityFields, activityValues, readActivityValues } from './ActivityFields';
import { dayValue, readDay, useDayOptions } from './days';
import { DragHandle } from './DragHandle';
import { useDragRow } from './dragging';
import { FormEnd } from './FormEnd';
import { FormNotes } from './FormNotes';
import { StepButtons } from './StepButtons';
import type { TabProps } from './TripPage';

interface ActivityProps extends TabProps {
  stop: StopView;
  activity: PlannedActivity;
}

const draftOf = (activityId: string) => `activity:${activityId}`;

export function ActivityRow(props: ActivityProps) {
  const { me, trip, edit, stop, activity } = props;
  const t = useTranslations('trip.activity');
  const dayOptions = useDayOptions(trip);
  const [editing, setEditing] = useState(() => hasTyped(me.id, draftOf(activity.id)));
  const [removing, setRemoving] = useState(false);
  const { name, dayOffset, startTime } = activity;
  // While its form is open, a drag would take the inputs along.
  const { row, handle, isDragging } = useDragRow(activity.id, editing);
  const step = (by: -1 | 1) => {
    const change = edit.adding ? null : moveStep(stop, activity, by);
    return change && (() => void edit.run(change));
  };
  const menuId = `move-${activity.id}`;
  const moveTo = (value: string) => {
    void edit.run(moveToDay(stop, activity, readDay(stop, value)));
    // In the list of the other day it is drawn anew, which would lose the focus.
    requestAnimationFrame(() => document.getElementById(menuId)?.focus());
  };
  const remove = async () => {
    const day = document.getElementById(menuId)?.closest('section');
    // The button that had the focus is gone.
    if ((await edit.run(removeActivity(activity))) === 'saved' && document.activeElement === document.body) day?.focus();
  };
  return (
    <li
      {...row}
      id={`activity-${activity.id}`}
      className={`scroll-mt-32 p-3 rounded-xl space-y-2 bg-[var(--ivory-dim)] ${isDragging ? 'relative z-10 shadow-xl' : ''}`}
    >
      <div className="flex items-start gap-3">
        {!editing && <DragHandle name={name} handle={handle} />}
        <ActivitySummary activity={activity} currency={trip.currency} />
      </div>
      {editing ? (
        <EditForm {...props} onClose={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            id={menuId}
            aria-label={t('moveTo', { name })}
            value={dayValue(dayOffset)}
            onChange={(event) => moveTo(event.target.value)}
            className="field-input !w-auto max-w-full min-h-11 !py-1.5 !px-3"
          >
            {dayOptions(stop).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div className="flex">
            {/* On a day, the time decides the place. */}
            {(dayOffset === null || startTime === null) && <StepButtons name={name} up={step(-1)} down={step(1)} />}
            <button type="button" className="icon-button !m-0" aria-label={t('edit', { name })} onClick={() => setEditing(true)}>
              <Pencil className="w-4 h-4" aria-hidden />
            </button>
            <button
              type="button"
              className="icon-button !m-0 text-[var(--terracotta-dim)]"
              aria-label={t('remove', { name })}
              onClick={() => setRemoving(true)}
            >
              <Trash2 className="w-4 h-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
      {removing && (
        <Confirm
          title={t('removeTitle')}
          action={t('removeAction')}
          busyText={t('removeAction')}
          danger
          run={async () => void remove()}
          onClose={() => setRemoving(false)}
        >
          <p className="break-words">{t('removeText', { name })}</p>
        </Confirm>
      )}
    </li>
  );
}

/** What there is to know about an activity, for reading only. */
export function ActivitySummary({ activity, currency }: { activity: PlannedActivity; currency: string }) {
  const { formatDuration, formatMoney } = useFormats();
  const t = useTranslations('trip.activity');
  const { name, category, startTime, durationMin, costMinor, costBasis, note } = activity;
  const price = () => {
    if (costMinor === null) return t('priceUnknown');
    if (costMinor === 0) return t('free');
    return `${formatMoney(costMinor, currency)} ${t(costBasis === 'person' ? 'perPerson' : 'perGroup')}`;
  };
  const facts = [
    t(`categories.${category}`),
    ...(durationMin === null ? [] : [formatDuration(durationMin)]),
    price(),
  ];
  return (
    <div className="flex-1 min-w-0 text-sm">
      {startTime && <p className="font-semibold text-[var(--terracotta-dim)]">{startTime}</p>}
      <h4 dir="auto" className="font-semibold break-words text-[var(--deep-forest)]">
        {name}
      </h4>
      <p className="text-xs text-[var(--text-muted)]">{facts.join(' · ')}</p>
      {note && (
        <p dir="auto" className="mt-1 text-xs whitespace-pre-wrap break-words text-[var(--text-secondary)]">
          {note}
        </p>
      )}
    </div>
  );
}

function EditForm({ onClose, ...props }: ActivityProps & { onClose(): void }) {
  const { trip, activity } = props;
  const own = activity.activityKey === null;
  const form = useTripForm(props, draftOf(activity.id), activityValues(activity, trip.currency), 'cost');
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const changes = form.changed(readActivityValues);
    if (Object.keys(changes).length > 0) await form.submit(changeActivity(activity, changes, form.currency));
    onClose();
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormNotes form={form} trip={trip} />
      <ActivityFields values={form.values} change={form.change} fields={fields} currency={form.currency} own={own} />
      <FormEnd busy={busy} error={error} onCancel={onClose} />
    </form>
  );
}

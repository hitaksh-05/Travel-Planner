import { Bus, Car, Pencil, Plane, Plus, Route, Ship, TrainFront } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { TextField } from '@/components/ui/Field';
import { moneyInput, parseMoneyInput } from '@/lib/client/format';
import { useFormats } from '@/lib/client/useFormats';
import { changeLeg, legNames, setLegMode, type LegDetails } from '@/lib/client/tripEdits';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { useTripForm, type InCurrency } from '@/lib/client/useTripForm';
import { hasTyped } from '@/lib/client/useTyped';
import { TRAVEL_MODES, type LegView, type LocalMoment, type TravelMode } from '@/lib/domain/travel';
import { FormEnd } from './FormEnd';
import { FormNotes } from './FormNotes';
import { useLegTime } from './legText';
import type { TabProps } from './TripPage';

const ICONS = { car: Car, train: TrainFront, flight: Plane, bus: Bus, ferry: Ship, other: Route } satisfies Record<TravelMode, typeof Car>;

interface LegProps extends TabProps {
  leg: LegView;
}

const legDraft = ({ fromStopId, toStopId }: LegView) => `leg:${fromStopId}:${toStopId}`;

/** The way from a city to the next: how, how long, and what the traveller knows about it. */
export function Leg(props: LegProps) {
  const { formatMoney } = useFormats();
  const { me, trip, edit, leg } = props;
  const t = useTranslations('trip.leg');
  const time = useLegTime();
  const modeId = useId();
  const [editing, setEditing] = useState(() => hasTyped(me.id, legDraft(leg)));
  const names = legNames(trip, leg);
  const Icon = ICONS[leg.mode];
  const isKnown = leg.depart !== null || leg.arrive !== null || leg.costMinor !== null;
  const EditIcon = isKnown ? Pencil : Plus;
  return (
    <div
      id={`leg-${leg.fromStopId}`}
      role="group"
      aria-label={t('name', names)}
      className="scroll-mt-32 ml-1 sm:ml-8 pl-3 sm:pl-4 py-1 space-y-3 text-sm border-l-2 border-dashed border-[var(--border)]"
    >
      <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 shrink-0 text-[var(--terracotta)]" aria-hidden />
          <label htmlFor={modeId} className="sr-only">
            {t('mode')}
          </label>
          <select
            id={modeId}
            value={leg.mode}
            onChange={(event) => void edit.run(setLegMode(trip, leg, event.target.value as TravelMode), { version: trip.version })}
            className="field-input !w-auto min-h-11 !py-1.5 !px-3"
          >
            {TRAVEL_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`modes.${mode}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-0 max-sm:order-last max-sm:basis-full">
          <p className="text-[var(--deep-forest)]">{time(leg)}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {t('km', { km: leg.km })}
            {leg.costMinor !== null && ` · ${formatMoney(leg.costMinor, trip.currency)}`}
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            aria-label={t(isKnown ? 'editTo' : 'addTo', names)}
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 px-2 sm:px-3 min-h-11 rounded-xl font-semibold text-[var(--terracotta-dim)] hover:bg-[var(--sand-light)]"
          >
            <EditIcon className="w-4 h-4" aria-hidden /> {t('details')}
          </button>
        )}
      </div>
      {editing && <LegForm {...props} onClose={() => setEditing(false)} />}
    </div>
  );
}

interface LegValues {
  departDate: string;
  departTime: string;
  arriveDate: string;
  arriveTime: string;
  /** Empty while it is unknown. */
  cost: string;
}

function startValues({ depart, arrive, costMinor }: LegView, currency: string): LegValues {
  return {
    departDate: depart?.date ?? '',
    departTime: depart?.time ?? '',
    arriveDate: arrive?.date ?? '',
    arriveTime: arrive?.time ?? '',
    cost: costMinor === null ? '' : moneyInput(costMinor, currency),
  };
}

function LegForm({ leg, onClose, ...props }: LegProps & { onClose(): void }) {
  const { trip } = props;
  const t = useTranslations('trip.leg');
  const amountWrong = useTranslations('newTrip.fields')('targetWrong');
  const form = useTripForm(props, legDraft(leg), startValues(leg, trip.currency), 'cost', true);
  const { values, change } = form;
  const names = legNames(trip, leg);
  const travelDay = trip.stops.find(({ id }) => id === leg.fromStopId)!.departure;

  const moment = (name: 'depart' | 'arrive', date: string, time: string): LocalMoment | null => {
    if (date === '' && time === '') return null;
    if (date === '' || time === '') throw new FieldProblem({ [`${name}.${date === '' ? 'date' : 'time'}`]: t('both') });
    return { date, time };
  };
  const read = ({ departDate, departTime, arriveDate, arriveTime, cost, currency }: LegValues & InCurrency): Required<LegDetails> => {
    const costMinor = cost.trim() === '' ? null : parseMoneyInput(cost, currency);
    if (costMinor === null && cost.trim() !== '') throw new FieldProblem({ costMinor: amountWrong });
    return { depart: moment('depart', departDate, departTime), arrive: moment('arrive', arriveDate, arriveTime), costMinor };
  };
  const close = () => {
    form.forget();
    onClose();
  };
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const changes = form.changed(read);
    if (Object.keys(changes).length > 0) await form.submit(changeLeg(trip, leg, changes, form.currency));
    close();
  });

  return (
    <form onSubmit={onSubmit} className="p-4 rounded-2xl space-y-4 bg-[var(--ivory-dim)]">
      <FormNotes form={form} trip={trip} />
      <div className="grid sm:grid-cols-2 gap-4">
        <TextField
          label={t('departDate')}
          name="depart.date"
          type="date"
          value={values.departDate}
          error={fields['depart.date']}
          onChange={(event) => change({ departDate: event.target.value })}
        />
        <TextField
          label={t('departTime')}
          hint={t('localTime', { city: names.from })}
          name="depart.time"
          type="time"
          value={values.departTime}
          error={fields['depart.time']}
          // Most leave on the day that the route says.
          onChange={({ target: { value } }) => change({ departTime: value, ...(value && !values.departDate && { departDate: travelDay }) })}
        />
        <TextField
          label={t('arriveDate')}
          name="arrive.date"
          type="date"
          value={values.arriveDate}
          error={fields['arrive.date']}
          onChange={(event) => change({ arriveDate: event.target.value })}
        />
        <TextField
          label={t('arriveTime')}
          hint={t('localTime', { city: names.to })}
          name="arrive.time"
          type="time"
          value={values.arriveTime}
          error={fields['arrive.time']}
          onChange={({ target: { value } }) =>
            change({ arriveTime: value, ...(value && !values.arriveDate && { arriveDate: values.departDate || travelDay }) })
          }
        />
        <TextField
          label={t('cost')}
          hint={t('costHint', { currency: form.currency })}
          name="costMinor"
          inputMode="decimal"
          autoComplete="off"
          value={values.cost}
          error={fields.costMinor}
          onChange={(event) => change({ cost: event.target.value })}
        />
      </div>
      <FormEnd busy={busy} error={error} onCancel={close} />
    </form>
  );
}

import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';
import { PhotoCredit } from '@/components/catalogue/PhotoCredit';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { Panel } from '@/components/ui/Panel';
import { Picture } from '@/components/ui/Picture';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import { moveStop, removeStop, setNights } from '@/lib/client/tripEdits';
import type { Opened } from '@/lib/client/useTripEdit';
import type { StopView } from '@/lib/domain/types';
import { AddCity } from './AddCity';
import { BookingLinks } from './BookingLinks';
import { useDragging, useDragRow } from './dragging';
import { DragHandle } from './DragHandle';
import { Leg } from './Leg';
import { LegLine } from './LegLine';
import { isTravel } from './legText';
import { StepButtons } from './StepButtons';
import { StillToPlan } from './StillToPlan';
import type { TabProps } from './TripPage';

/** The route: which cities, in which order, for how many nights. */
export function Destinations(props: TabProps) {
  return (
    <div className="space-y-8">
      {canEdit(props.trip) ? <Changeable {...props} /> : <Readable trip={props.trip} />}
      <BookingLinks trip={props.trip} partners={props.partners} />
    </div>
  );
}

/** The same route for viewers. */
function Readable({ trip }: Pick<TabProps, 'trip'>) {
  const t = useTranslations('trip.route');
  const legTexts = useTranslations('trip.leg');
  const none = useTranslations('trip.overview')('noRoute');
  return (
    <Panel title={t('title')}>
      {trip.stops.length === 0 && <p className="text-sm text-[var(--text-muted)]">{none}</p>}
      {trip.legs.some((leg) => isTravel(trip, leg)) && <p className="text-sm text-[var(--text-muted)]">{legTexts('note')}</p>}
      <ol aria-label={t('title')} className="space-y-3">
        {trip.stops.map((stop, i) => (
          <li key={stop.id} id={`leg-${stop.id}`} className="scroll-mt-32 space-y-3">
            {i > 0 && <LegLine trip={trip} toStopId={stop.id} />}
            <div className="flex items-center gap-3 p-3 sm:p-4 rounded-2xl bg-[var(--ivory-dim)] border border-[var(--border-subtle)]">
              <StopSummary stop={stop} number={i + 1} />
              <span className="max-sm:hidden text-sm">{stop.nights} {t('unit', { count: stop.nights })}</span>
            </div>
          </li>
        ))}
      </ol>
      <StillToPlan nights={trip.unplannedNights} />
    </Panel>
  );
}

function Changeable(props: TabProps) {
  const { trip, edit } = props;
  const t = useTranslations('trip.route');
  const { stops, legs } = trip;
  const legTexts = useTranslations('trip.leg');
  const list = useRef<HTMLOListElement>(null);
  const nameOf = (id: string) => stops.find((stop) => stop.id === id)?.city.name ?? '';
  const dragging = useDragging(nameOf);

  const move = (id: string, to: number) => void edit.run(moveStop(trip, id, to));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id && !edit.adding) move(String(active.id), stops.findIndex(({ id }) => id === over.id));
  };
  const remove = async (stop: StopView) => {
    // The button that had the focus is gone.
    if ((await edit.run(removeStop(stop))) === 'saved' && document.activeElement === document.body) list.current?.focus();
  };

  const isTravelling = legs.some((leg) => isTravel(trip, leg));
  return (
    <div className="space-y-8">
      <Panel title={t('title')}>
        <p className="text-sm text-[var(--text-muted)]">{stops.length > 0 ? t('hint') : t('none')}</p>
        {isTravelling && <p className="text-sm text-[var(--text-muted)]">{legTexts('note')}</p>}
        <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd} {...dragging}>
          <SortableContext items={stops} strategy={verticalListSortingStrategy}>
            <ol ref={list} tabIndex={-1} aria-label={t('title')} className="space-y-3 outline-none">
              {stops.map((stop, i) => (
                <StopRow
                  key={stop.id}
                  stop={stop}
                  number={i + 1}
                  up={i > 0 && !edit.adding ? () => move(stop.id, i - 1) : null}
                  down={i < stops.length - 1 && !edit.adding ? () => move(stop.id, i + 1) : null}
                  version={trip.version}
                  setNights={(nights, opened) => void edit.run(setNights(stop, nights), opened)}
                  remove={() => void remove(stop)}
                >
                  {legs[i] && isTravel(trip, legs[i]) && <Leg key={legs[i].toStopId} {...props} leg={legs[i]} />}
                </StopRow>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        <StillToPlan nights={trip.unplannedNights} />
      </Panel>
      <AddCity trip={trip} edit={edit} />
    </div>
  );
}

interface StopRowProps {
  stop: StopView;
  number: number;
  up: (() => void) | null;
  down: (() => void) | null;
  /** Of the trip. */
  version: number;
  setNights(nights: number, opened: Opened): void;
  remove(): void;
  /** The way to the next stop. */
  children: ReactNode;
}

function StopRow({ stop, number, up, down, version, setNights, remove, children }: StopRowProps) {
  const t = useTranslations('trip.route');
  const { city } = stop;
  const { row, handle, isDragging } = useDragRow(stop.id);
  return (
    <li {...row} className={`space-y-3 ${isDragging ? 'relative z-10' : ''}`}>
      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4 rounded-2xl bg-[var(--ivory-dim)] border border-[var(--border-subtle)] ${isDragging ? 'shadow-xl' : ''}`}
      >
        <div className="flex items-center gap-3 flex-1 basis-60 min-w-0">
          <DragHandle name={city.name} handle={handle} />
          <StopSummary stop={stop} number={number} />
        </div>
        {/* On one line also at 360 px, so there the buttons are a little narrower. */}
        <div className="flex items-center justify-between gap-2 max-sm:w-full max-sm:[&_button]:!w-10">
          <NightsStepper city={city.name} nights={stop.nights} version={version} onChange={setNights} />
          <div className="flex">
            <StepButtons name={city.name} up={up} down={down} />
            <button type="button" className="icon-button !m-0 text-[var(--terracotta-dim)]" aria-label={t('remove', { name: city.name })} onClick={remove}>
              <Trash2 className="w-4 h-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
      {children}
    </li>
  );
}

function StopSummary({ stop, number }: { stop: StopView; number: number }) {
  const whereIs = useWhereIs();
  const { formatDate } = useFormats();
  const t = useTranslations('trip.route');
  const { city, arrival, departure } = stop;
  return (
    <>
      <span aria-hidden className="w-8 h-8 shrink-0 rounded-xl font-bold text-sm flex items-center justify-center bg-[var(--deep-forest)] text-[var(--warm-ivory)]">
        {number}
      </span>
      <Picture src={city.imageUrl} alt="" className="hidden sm:flex w-12 h-12 shrink-0 rounded-xl" />
      <div className="flex-1 min-w-0">
        <h3 className="font-display text-lg font-bold break-words text-[var(--deep-forest)]">{city.name}</h3>
        <p className="text-xs text-[var(--text-muted)]">{whereIs(city)}</p>
        <p className="text-xs text-[var(--text-secondary)]">
          {formatDate(arrival, 'day')} – {formatDate(departure, 'day')}{' '}
          {/* Beside the number there is no room for it on a phone. */}
          <span aria-hidden className="sm:hidden whitespace-nowrap">· {stop.nights} {t('unit', { count: stop.nights })}</span>
        </p>
        {/* The picture is not there on phones either. */}
        <PhotoCredit of={city} className="max-sm:hidden text-[var(--text-muted)]" />
      </div>
    </>
  );
}

const MAX_NIGHTS = 365;

interface StepperProps {
  city: string;
  nights: number;
  version: number;
  onChange(nights: number, opened: Opened): void;
}

/** A number typed into the middle counts once it is complete. */
function NightsStepper({ city, nights, version, onChange }: StepperProps) {
  const t = useTranslations('trip.route');
  const [typed, setTyped] = useState<{ text: string; opened: Opened } | null>(null);
  const finish = () => {
    if (typed === null) return;
    setTyped(null);
    const { text, opened } = typed;
    const wanted = Number(text);
    if (text !== '' && Number.isInteger(wanted) && wanted >= 0 && wanted <= MAX_NIGHTS && wanted !== nights) onChange(wanted, opened);
  };
  const step = (label: string, by: number, Icon: typeof Plus) => {
    const possible = nights + by >= 0 && nights + by <= MAX_NIGHTS;
    return (
      <button
        type="button"
        aria-label={label}
        aria-disabled={possible ? undefined : true}
        onClick={() => possible && onChange(nights + by, { version })}
        className="icon-button !m-0 aria-disabled:opacity-30 aria-disabled:cursor-default"
      >
        <Icon className="w-4 h-4" aria-hidden />
      </button>
    );
  };
  return (
    <div className="flex items-center gap-1">
      <div role="group" aria-label={t('nightsIn', { name: city })} className="flex items-center rounded-xl bg-white border border-[var(--border)]">
        {step(t('less', { name: city }), -1, Minus)}
        <input
          type="number"
          min={0}
          max={MAX_NIGHTS}
          aria-label={t('nightsIn', { name: city })}
          value={typed?.text ?? nights}
          onChange={(event) => setTyped({ text: event.target.value, opened: typed?.opened ?? { version } })}
          onBlur={finish}
          onKeyDown={(event) => event.key === 'Enter' && finish()}
          className="plain-number w-11 h-11 text-center text-base font-semibold text-[var(--deep-forest)]"
        />
        {step(t('more', { name: city }), 1, Plus)}
      </div>
      <span aria-hidden className="max-sm:hidden text-xs text-[var(--text-muted)]">
        {t('unit', { count: nights })}
      </span>
    </div>
  );
}

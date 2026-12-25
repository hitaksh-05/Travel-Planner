import { closestCorners, DndContext, useDroppable, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Building2, CalendarDays, List, Plus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { PlacesCredit } from '@/components/catalogue/PlacesNote';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { Tabs } from '@/components/ui/Tabs';
import { canEdit } from '@/lib/client/access';
import { dayPlace, dropActivity, ofDay } from '@/lib/client/tripEdits';
import type { StopView } from '@/lib/domain/types';
import { ActivityRow } from './ActivityRow';
import { Calendar } from './Calendar';
import { DayList } from './DayList';
import { dayValue, daysOf, useDayName } from './days';
import { useDragging } from './dragging';
import { isTravel, useLegText } from './legText';
import { StillToPlan } from './StillToPlan';
import { tabPage } from './tabPage';
import type { TabProps } from './TripPage';

const VIEWS = { timeline: Building2, list: List, calendar: CalendarDays };
const VIEW_NAMES = Object.keys(VIEWS) as (keyof typeof VIEWS)[];

/** The days of the trip. `&view=` says how: by city, where they can be changed, or by date in a list or calendar. */
export function Itinerary(props: TabProps) {
  const t = useTranslations('trip.pick');
  const views = useTranslations('trip.views');
  const empty = useTranslations('trip.overview')('noRoute');
  const asked = useSearchParams().get('view');
  const { trip } = props;
  // The view by city is for making changes.
  const names = canEdit(trip) ? VIEW_NAMES : VIEW_NAMES.filter((name) => name !== 'timeline');
  const current = names.find((name) => name === asked) ?? names[0];
  if (trip.stops.length === 0) {
    return (
      <EmptyState title={canEdit(trip) ? t('noCities') : empty}>
        {canEdit(trip) && (
          <Link href={tabPage(trip.id, 'destinations')} className={buttonClass('primary')}>
            {t('addCities')}
          </Link>
        )}
      </EmptyState>
    );
  }
  return (
    <section aria-label={views('label')} className="space-y-8">
      <Tabs
        label={views('label')}
        tabs={names.map((name) => ({
          href: tabPage(trip.id, 'itinerary', name === names[0] ? {} : { view: name }),
          label: views(name),
          icon: VIEWS[name],
          current: name === current,
        }))}
      />
      {canEdit(trip) && current !== 'timeline' && <p className="text-sm text-[var(--text-muted)]">{views('hint')}</p>}
      {current === 'timeline' && <Timeline {...props} />}
      {current === 'list' && <DayList trip={trip} />}
      {current === 'calendar' && <Calendar trip={trip} />}
      <PlacesCredit of={trip.stops.flatMap(({ activities }) => activities)} />
    </section>
  );
}

/** Every day of every city. A travel day belongs to two cities, so it is in both. */
function Timeline(props: TabProps) {
  const { trip } = props;
  return (
    <div className="space-y-8">
      {trip.stops.map((stop, i) => (
        <StopDays key={stop.id} {...props} stop={stop} from={trip.stops[i - 1]} to={trip.stops[i + 1]} />
      ))}
      <StillToPlan nights={trip.unplannedNights} />
    </div>
  );
}

interface StopProps extends TabProps {
  stop: StopView;
}

/** The stops before and after it, if any, are for the travel days. */
function StopDays({ from, to, ...props }: StopProps & { from?: StopView; to?: StopView }) {
  const { stop, trip, edit } = props;
  const t = useTranslations('trip.days');
  const dayName = useDayName(trip);
  const days = [...daysOf(stop), null];
  const dragging = useDragging((id) => {
    const day = days.find((each) => dayPlace(each) === id);
    return day === undefined ? (stop.activities.find((each) => each.id === id)?.name ?? '') : dayName(stop, day);
  });
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || edit.adding) return;
    for (const change of dropActivity(stop, String(active.id), String(over.id))) void edit.run(change);
  };
  const legText = useLegText(trip.currency);
  const leg = trip.legs.find(({ fromStopId }) => fromStopId === stop.id);
  const travel = (day: number | null) => [
    ...(from && day === 0 ? [t('from', { city: from.city.name })] : []),
    ...(to && day === stop.nights ? [[t('to', { city: to.city.name }), ...(leg && isTravel(trip, leg) ? [legText(leg)] : [])].join(' · ')] : []),
  ];
  return (
    <Panel title={stop.city.name}>
      <DndContext collisionDetection={closestCorners} onDragEnd={onDragEnd} {...dragging}>
        <div className="space-y-4">
          {days.map((day) => (
            <Day key={dayPlace(day)} {...props} day={day} name={dayName(stop, day)} travel={travel(day)} />
          ))}
        </div>
      </DndContext>
    </Panel>
  );
}

function Day({ day, name, travel, ...props }: StopProps & { day: number | null; name: string; travel: string[] }) {
  const { stop, trip } = props;
  const t = useTranslations('trip.days');
  const headingId = useId();
  const { setNodeRef, isOver, over } = useDroppable({ id: dayPlace(day) });
  const activities = ofDay(stop, day);
  const isTarget = isOver || activities.some(({ id }) => id === over?.id);
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      tabIndex={-1}
      className={`rounded-2xl p-3 sm:p-4 space-y-3 border-2 outline-none ${day === null ? 'border-dashed' : ''} ${isTarget ? 'border-[var(--terracotta)]' : 'border-[var(--border-subtle)]'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="font-display text-lg font-bold text-[var(--deep-forest)]">{name}</h3>
          {travel.map((text) => (
            <p key={text} className="text-xs text-[var(--text-muted)]">
              {text}
            </p>
          ))}
        </div>
        <Link
          href={tabPage(trip.id, 'activities', { stop: stop.id, day: dayValue(day) })}
          aria-label={t('addTo', { day: name })}
          className="inline-flex items-center gap-1 px-3 min-h-11 rounded-xl text-sm font-semibold text-[var(--terracotta-dim)] hover:bg-[var(--sand-light)]"
        >
          <Plus className="w-4 h-4" aria-hidden /> {t('add')}
        </Link>
      </div>
      {activities.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">{day === null ? t('allScheduled') : t('empty')}</p>
      ) : (
        <SortableContext items={activities} strategy={verticalListSortingStrategy}>
          <ul aria-label={t('listOf', { city: stop.city.name, day: name })} className="space-y-2">
            {activities.map((activity) => (
              <ActivityRow key={activity.id} {...props} activity={activity} />
            ))}
          </ul>
        </SortableContext>
      )}
    </section>
  );
}

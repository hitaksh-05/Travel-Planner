import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Fragment, useId, type ReactNode } from 'react';
import { canEdit } from '@/lib/client/access';
import { ofDay } from '@/lib/client/tripEdits';
import type { PlannedActivity, StopView, TripView } from '@/lib/domain/types';
import { ActivitySummary } from './ActivityRow';
import { datesOf, dayValue, useDateName, type TripDay } from './days';
import { LegLine } from './LegLine';
import { tabPage } from './tabPage';

/** Every date of the trip in turn, for reading and printing. */
export function DayList({ trip }: { trip: TripView }) {
  return (
    <div className="space-y-4">
      {datesOf(trip).map((day) => (
        <DayPlan key={day.date} trip={trip} day={day} />
      ))}
      <Unscheduled trip={trip} />
    </div>
  );
}

/** All that happens on one date. A travel day has two cities. */
export function DayPlan({ trip, day: { date, places } }: { trip: TripView; day: TripDay }) {
  const t = useTranslations('trip.views');
  const name = useDateName(trip)(date);
  return (
    <DaySection title={name}>
      {places.length === 0 && <p className="text-sm text-[var(--text-muted)]">{t('noCity')}</p>}
      {places.map(({ stop, dayOffset, activities }, i) => (
        <Fragment key={stop.id}>
          {i > 0 && <LegLine trip={trip} toStopId={stop.id} />}
          <CityPlan trip={trip} stop={stop} dayOffset={dayOffset} dayName={name} activities={activities} />
        </Fragment>
      ))}
    </DaySection>
  );
}

/** Nothing when every activity has a day. */
export function Unscheduled({ trip }: { trip: TripView }) {
  const t = useTranslations('trip.days');
  const stops = trip.stops.filter((stop) => ofDay(stop, null).length > 0);
  if (stops.length === 0) return null;
  return (
    <DaySection title={t('notScheduled')}>
      {stops.map((stop) => (
        <CityPlan key={stop.id} trip={trip} stop={stop} dayOffset={null} dayName={t('notScheduled')} activities={ofDay(stop, null)} />
      ))}
    </DaySection>
  );
}

function DaySection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="panel !p-4 sm:!p-6 space-y-3">
      <h3 id={id} className="font-display text-lg font-bold text-[var(--deep-forest)]">
        {title}
      </h3>
      {children}
    </section>
  );
}

interface CityPlanProps {
  trip: TripView;
  stop: StopView;
  dayOffset: number | null;
  dayName: string;
  activities: PlannedActivity[];
}

function CityPlan({ trip, stop, dayOffset, dayName, activities }: CityPlanProps) {
  const t = useTranslations('trip');
  const { city } = stop;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm font-semibold break-words text-[var(--terracotta-dim)]">{city.name}</p>
        {canEdit(trip) && (
          <Link
            href={tabPage(trip.id, 'activities', { stop: stop.id, day: dayValue(dayOffset) })}
            aria-label={t('days.addTo', { day: `${city.name}, ${dayName}` })}
            className="inline-flex shrink-0 items-center gap-1 px-3 min-h-11 rounded-xl text-sm font-semibold text-[var(--terracotta-dim)] hover:bg-[var(--sand-light)]"
          >
            <Plus className="w-4 h-4" aria-hidden /> {t('days.add')}
          </Link>
        )}
      </div>
      {activities.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">{t('views.nothing')}</p>
      ) : (
        <ul aria-label={t('days.listOf', { city: city.name, day: dayName })} className="space-y-2">
          {activities.map((activity) => (
            <li key={activity.id} id={`activity-${activity.id}`} className="scroll-mt-32 p-3 rounded-xl bg-[var(--ivory-dim)]">
              <ActivitySummary activity={activity} currency={trip.currency} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

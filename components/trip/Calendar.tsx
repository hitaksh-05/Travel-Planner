import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormats } from '@/lib/client/useFormats';
import { useToday } from '@/lib/client/useToday';
import { addDays, type DateStr } from '@/lib/domain/dates';
import type { TripView } from '@/lib/domain/types';
import { DayPlan, Unscheduled } from './DayList';
import { datesOf, type TripDay } from './days';

/** Any Sunday. Weeks start on one, as dates are written the American way. */
const SUNDAY = '2027-02-28';
const weekdayOf = (date: DateStr) => new Date(`${date}T00:00Z`).getUTCDay();

/** Weeks from Sunday to Saturday. Null for dates before and after the trip. */
function weeksOf(days: TripDay[]): (TripDay | null)[][] {
  const cells = [...Array<null>(weekdayOf(days[0].date)).fill(null), ...days];
  return Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, i) => cells[week * 7 + i] ?? null),
  );
}

/** The trip in weeks, with all details of the chosen day below. */
export function Calendar({ trip }: { trip: TripView }) {
  const { formatDate } = useFormats();
  const t = useTranslations('trip.views');
  const today = useToday();
  const [chosen, setChosen] = useState<DateStr | null>(null);
  const days = datesOf(trip);
  const shown = days.find(({ date }) => date === chosen) ?? days.find(({ date }) => date === today) ?? days[0];
  return (
    <div className="space-y-4">
      <div className="panel !p-2 sm:!p-6">
        <p className="p-2 text-sm text-[var(--text-muted)]">{t('choose')}</p>
        <table className="w-full table-fixed border-separate border-spacing-0.5 sm:border-spacing-1">
          <thead>
            <tr>
              {Array.from({ length: 7 }, (_, i) => formatDate(addDays(SUNDAY, i), 'weekday')).map((name) => (
                <th key={name} scope="col" className="py-1 text-xs font-semibold text-[var(--text-muted)]">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeksOf(days).map((week, i) => (
              <tr key={i}>
                {week.map((day, weekday) => (
                  // A height, so that the button in it can fill the cell.
                  <td key={weekday} className="h-px align-top">
                    {day && <DayCell day={day} isFirst={day === days[0]} isShown={day === shown} onChoose={() => setChosen(day.date)} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DayPlan trip={trip} day={shown} />
      <Unscheduled trip={trip} />
    </div>
  );
}

function DayCell({ day: { date, places }, isFirst, isShown, onChoose }: { day: TripDay; isFirst: boolean; isShown: boolean; onChoose(): void }) {
  const { formatDate } = useFormats();
  const t = useTranslations('common');
  const activities = places.flatMap((place) => place.activities);
  const number = Number(date.slice(-2));
  return (
    <button
      type="button"
      aria-pressed={isShown}
      onClick={onChoose}
      className="flex flex-col w-full h-full min-h-14 sm:min-h-24 p-1 sm:p-2 gap-0.5 rounded-lg text-left text-xs cursor-pointer bg-[var(--ivory-dim)] hover:bg-[var(--sand-light)] outline-offset-0 aria-pressed:ring-2 aria-pressed:ring-[var(--terracotta)]"
    >
      <span className="sr-only">{formatDate(date, 'day')}</span>
      <span aria-hidden className="font-semibold text-[var(--deep-forest)]">
        {(isFirst || number === 1) && <span className="block sm:inline">{formatDate(date, 'month')} </span>}
        {number}
      </span>
      {/* No room for names on a phone. They are below the calendar once a day is chosen. */}
      <span className="max-sm:sr-only w-full break-words font-semibold text-[var(--terracotta-dim)]">
        {places.map(({ stop }) => stop.city.name).join(' → ')}
      </span>
      {activities.length > 0 && (
        <>
          <span className="sm:hidden self-end px-1.5 rounded-full text-[var(--warm-ivory)] bg-[var(--deep-forest)]">
            <span aria-hidden>{activities.length}</span>
            <span className="sr-only">{t('activities', { count: activities.length })}</span>
          </span>
          {activities.map(({ id, startTime, name }) => (
            <span key={id} className="hidden sm:block w-full break-words text-[var(--text-secondary)]">
              {startTime && <span className="font-semibold">{startTime} </span>}
              <bdi>{name}</bdi>
            </span>
          ))}
        </>
      )}
    </button>
  );
}

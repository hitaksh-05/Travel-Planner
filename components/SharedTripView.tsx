import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { needCredit, PLACES_LINKS } from '@/components/catalogue/placesLinks';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { CloudBank, Painting } from '@/components/landing/Painting';
import { MakeYours } from '@/components/trips/MakeYours';
import { buttonClass } from '@/components/ui/Button';
import { Picture } from '@/components/ui/Picture';
import { useFormats } from '@/lib/client/useFormats';
import { addDays, nightsBetween, type DateStr } from '@/lib/domain/dates';
import type { SharedStop, SharedTrip } from '@/lib/domain/types';

const FOREST = { color: 'var(--night)' };
const MUTED = { color: 'var(--text-muted)' };

const COPY_ID = 'copy';

/** A shared trip, for reading and copying. */
export function SharedTripView({ trip, shareKey }: { trip: SharedTrip; shareKey: string }) {
  const { startDate, endDate, currency } = trip;
  const t = useTranslations('sharedTrip');
  const places = useTranslations('places');
  const leg = useTranslations('trip.leg');
  const { formatDate, formatDuration, formatMoney } = useFormats();
  /** Such as `Paris → Rome: Train, about 5 hr (rough estimate)`. The first leg is 0. */
  const legText = (i: number): string => {
    const { mode, estimatedMinutes } = trip.legs[i];
    const time = estimatedMinutes === null ? leg('noEstimate') : leg('estimate', { duration: formatDuration(estimatedMinutes) });
    return `${trip.stops[i].city.name} → ${trip.stops[i + 1].city.name}: ${leg(`modes.${mode}`)}, ${time}`;
  };
  return (
    <div style={{ background: 'var(--paper)' }}>
      <header className="shared-head cover on-dark relative overflow-hidden" style={{ background: 'var(--night)' }}>
        <Painting cityKey={trip.stops[0]?.city.key ?? 'goa'} framing="banner" />
        {trip.coverUrl && <Picture src={trip.coverUrl} alt="" eager className="absolute inset-0 w-full h-full [&_svg]:hidden" />}
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to bottom, rgba(36,24,34,0.55), rgba(36,24,34,0.92))' }}
        />
        <CloudBank seed={3} className="sky-clouds" />
        <div className="relative max-w-5xl mx-auto px-6 sm:px-8 pt-24 pb-24 space-y-6 text-[var(--paper)]">
          <div className="space-y-4">
            <p className="text-xs tracking-widest uppercase" style={{ color: 'var(--blush)' }}>
              {t('badge')}
            </p>
            <h1 dir="auto" className="sky-title sky-name">
              {trip.title}
            </h1>
            <p className="text-sm break-words">
              {t('by')} <bdi>{trip.ownerName}</bdi>
            </p>
          </div>
          <dl className="grid sm:grid-cols-3 gap-4 text-sm">
            <Fact label={t('dates')}>
              {formatDate(startDate, 'date')} – {formatDate(endDate, 'date')}
            </Fact>
            <Fact label={t('travellers')}>{trip.travellers}</Fact>
            <Fact label={t('total')}>{formatMoney(trip.totalMinor, currency)}</Fact>
          </dl>
          <p className="text-xs" style={{ color: 'var(--blush)' }}>
            {t('totalNote')}
            {trip.unpricedActivities > 0 && ` ${t('unpriced', { count: trip.unpricedActivities })}`}
          </p>
          <a href={`#${COPY_ID}`} className={buttonClass('primary')}>
            {t('copyLink')}
          </a>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 sm:px-8 py-12 space-y-12">
        {trip.note !== '' && (
          <Section title={t('about')}>
            <p dir="auto" className="whitespace-pre-wrap break-words">
              {trip.note}
            </p>
          </Section>
        )}
        <Section title={t('route')}>
          {trip.stops.length === 0 && <p style={MUTED}>{t('noCities')}</p>}
          <ol className="flex flex-wrap gap-2">
            {trip.stops.map(({ city }, i) => (
              <li
                key={i}
                className="px-4 py-2 rounded-xl text-sm font-semibold"
                style={{ background: 'white', border: '1px solid var(--border-subtle)', ...FOREST }}
              >
                {i + 1}. {city.name}
              </li>
            ))}
          </ol>
        </Section>
        {trip.stops.length > 0 && (
          <Section title={t('plan')}>
            {trip.legs.length > 0 && (
              <p className="text-sm" style={MUTED}>
                {leg('note')}
              </p>
            )}
            {trip.stops.map((stop, i) => (
              <Fragment key={i}>
                {i > 0 && trip.stops[i - 1].city.key !== stop.city.key && (
                  <p className="px-6 text-sm" style={MUTED}>
                    {legText(i - 1)}
                  </p>
                )}
                <Stop stop={stop} currency={currency} />
              </Fragment>
            ))}
            {needCredit(trip.stops.flatMap(({ activities }) => activities)) && (
              <p className="text-xs" style={MUTED}>
                {places.rich('credit', PLACES_LINKS)}
              </p>
            )}
          </Section>
        )}
        {/* It runs in the browser, so its props are in the page for anyone to read. */}
        <MakeYours
          id={COPY_ID}
          texts="sharedTrip.copy"
          path={`/api/v1/shared/${encodeURIComponent(shareKey)}/copy`}
          nights={nightsBetween(startDate, endDate)}
        />
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs" style={{ color: 'var(--blush)' }}>
        {label}
      </dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-3xl font-bold" style={FOREST}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stop({ stop, currency }: { stop: SharedStop; currency: string }) {
  const { city, arrival, departure, activities } = stop;
  const t = useTranslations('sharedTrip');
  const whereIs = useWhereIs();
  const { formatDate, formatMoney } = useFormats();
  const priceText = ({ costMinor, costBasis }: SharedStop['activities'][number]): string => {
    if (costMinor === null) return t('priceUnknown');
    if (costMinor === 0) return t('free');
    return `${formatMoney(costMinor, currency)} ${costBasis === 'person' ? t('perPerson') : t('perGroup')}`;
  };
  const dayOf = (offset: number | null): DateStr | null => (offset === null ? null : addDays(arrival, offset));
  const days = Map.groupBy(activities, ({ dayOffset }) => dayOf(dayOffset));
  return (
    <article className="rounded-2xl p-6 space-y-4" style={{ background: 'white', border: '1px solid var(--border-subtle)' }}>
      <div>
        <h3 className="text-lg font-semibold" style={FOREST}>
          {city.name}, {whereIs(city)}
        </h3>
        <p className="text-sm" style={MUTED}>
          {formatDate(arrival, 'day')} – {formatDate(departure, 'day')}
        </p>
      </div>
      {days.size === 0 && (
        <p className="text-sm" style={MUTED}>
          {t('noActivities')}
        </p>
      )}
      {[...days].map(([date, planned]) => (
        <div key={date} className="space-y-2">
          <h4 className="text-sm font-semibold" style={{ color: 'var(--rust-deep)' }}>
            {date === null ? t('notScheduled') : formatDate(date, 'day')}
          </h4>
          <ul className="space-y-2">
            {planned.map((activity, i) => (
              <li
                key={i}
                className="flex flex-wrap justify-between gap-x-4 gap-y-1 rounded-xl p-3 text-sm"
                style={{ background: 'var(--peach-dim)' }}
              >
                <span className="min-w-0 break-words">
                  {activity.startTime && <span className="font-semibold">{activity.startTime} </span>}
                  <bdi>{activity.name}</bdi>
                </span>
                <span style={FOREST}>{priceText(activity)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </article>
  );
}

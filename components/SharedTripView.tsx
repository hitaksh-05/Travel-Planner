import { createTranslator } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { needCredit, PLACES_LINKS } from '@/components/catalogue/placesLinks';
import { whereIs } from '@/components/catalogue/options';
import { MakeYours } from '@/components/trips/MakeYours';
import { buttonClass } from '@/components/ui/Button';
import { Picture } from '@/components/ui/Picture';
import { formatDate, formatDuration, formatMoney } from '@/lib/client/format';
import { addDays, nightsBetween, type DateStr } from '@/lib/domain/dates';
import type { SharedStop, SharedTrip } from '@/lib/domain/types';
import catalogue from '@/messages/en.catalogue.json';
import sharedTexts from '@/messages/en.shared.json';
import tripTexts from '@/messages/en.trip.json';

const text = sharedTexts.sharedTrip;
// Texts with something to fill in are not plain text in the built app.
const shared = createTranslator({ locale: 'en', messages: sharedTexts, namespace: 'sharedTrip' });
const places = createTranslator({ locale: 'en', messages: catalogue, namespace: 'places' });
const leg = createTranslator({ locale: 'en', messages: tripTexts, namespace: 'trip.leg' });
const FOREST = { color: 'var(--deep-forest)' };
const MUTED = { color: 'var(--text-muted)' };

const COPY_ID = 'copy';

/** A shared trip, for reading and copying. */
export function SharedTripView({ trip, shareKey }: { trip: SharedTrip; shareKey: string }) {
  const { startDate, endDate, currency } = trip;
  return (
    <div style={{ background: 'var(--warm-ivory)' }}>
      <header className="on-dark relative overflow-hidden" style={{ background: 'var(--deep-forest)' }}>
        {trip.coverUrl && <Picture src={trip.coverUrl} alt="" eager className="absolute inset-0 w-full h-full [&_svg]:hidden" />}
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to bottom, rgba(16,38,31,0.55), rgba(16,38,31,0.92))' }}
        />
        <div className="relative max-w-5xl mx-auto px-6 sm:px-8 pt-24 pb-10 space-y-6 text-[var(--warm-ivory)]">
          <div className="space-y-4">
            <p className="text-xs tracking-widest uppercase" style={{ color: 'var(--soft-sand)' }}>
              {text.badge}
            </p>
            <h1 dir="auto" className="font-display text-4xl sm:text-6xl font-bold leading-tight break-words">
              {trip.title}
            </h1>
            <p className="text-sm break-words">
              {text.by} <bdi>{trip.ownerName}</bdi>
            </p>
          </div>
          <dl className="grid sm:grid-cols-3 gap-4 text-sm">
            <Fact label={text.dates}>
              {formatDate(startDate, 'date')} – {formatDate(endDate, 'date')}
            </Fact>
            <Fact label={text.travellers}>{trip.travellers}</Fact>
            <Fact label={text.total}>{formatMoney(trip.totalMinor, currency)}</Fact>
          </dl>
          <p className="text-xs" style={{ color: 'var(--soft-sand)' }}>
            {text.totalNote}
            {trip.unpricedActivities > 0 && ` ${shared('unpriced', { count: trip.unpricedActivities })}`}
          </p>
          <a href={`#${COPY_ID}`} className={buttonClass('primary')}>
            {text.copyLink}
          </a>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 sm:px-8 py-12 space-y-12">
        {trip.note !== '' && (
          <Section title={text.about}>
            <p dir="auto" className="whitespace-pre-wrap break-words">
              {trip.note}
            </p>
          </Section>
        )}
        <Section title={text.route}>
          {trip.stops.length === 0 && <p style={MUTED}>{text.noCities}</p>}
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
          <Section title={text.plan}>
            {trip.legs.length > 0 && (
              <p className="text-sm" style={MUTED}>
                {leg('note')}
              </p>
            )}
            {trip.stops.map((stop, i) => (
              <Fragment key={i}>
                {i > 0 && trip.stops[i - 1].city.key !== stop.city.key && (
                  <p className="px-6 text-sm" style={MUTED}>
                    {legText(trip, i - 1)}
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

/** Such as `Paris → Rome: Train, about 5 hr (rough estimate)`. The first leg is 0. */
function legText({ stops, legs }: SharedTrip, i: number): string {
  const { mode, estimatedMinutes } = legs[i];
  const time = estimatedMinutes === null ? leg('noEstimate') : leg('estimate', { duration: formatDuration(estimatedMinutes) });
  return `${stops[i].city.name} → ${stops[i + 1].city.name}: ${leg(`modes.${mode}`)}, ${time}`;
}

function priceText({ costMinor, costBasis }: SharedStop['activities'][number], currency: string): string {
  if (costMinor === null) return text.priceUnknown;
  if (costMinor === 0) return text.free;
  return `${formatMoney(costMinor, currency)} ${costBasis === 'person' ? text.perPerson : text.perGroup}`;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs" style={{ color: 'var(--soft-sand)' }}>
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
          {text.noActivities}
        </p>
      )}
      {[...days].map(([date, planned]) => (
        <div key={date} className="space-y-2">
          <h4 className="text-sm font-semibold" style={{ color: 'var(--terracotta-dim)' }}>
            {date === null ? text.notScheduled : formatDate(date, 'day')}
          </h4>
          <ul className="space-y-2">
            {planned.map((activity, i) => (
              <li
                key={i}
                className="flex flex-wrap justify-between gap-x-4 gap-y-1 rounded-xl p-3 text-sm"
                style={{ background: 'var(--ivory-dim)' }}
              >
                <span className="min-w-0 break-words">
                  {activity.startTime && <span className="font-semibold">{activity.startTime} </span>}
                  <bdi>{activity.name}</bdi>
                </span>
                <span style={FOREST}>{priceText(activity, currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </article>
  );
}

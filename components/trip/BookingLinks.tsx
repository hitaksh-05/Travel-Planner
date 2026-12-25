import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Panel } from '@/components/ui/Panel';
import { legNames } from '@/lib/client/tripEdits';
import { stayLink, ticketsLink, travelLink, type OutsideLink, type Partners } from '@/lib/domain/booking';
import type { TripView } from '@/lib/domain/types';
import { isTravel } from './legText';

/**
 * Searches on other sites: a place for each town with a night, things to do there,
 * and each way between towns, by its mode, on the day that was entered or the route says.
 * Apart from the route, whose rows have no room for them on a phone.
 */
export function BookingLinks({ trip, partners = {} }: { trip: TripView; partners?: Partners }) {
  const t = useTranslations('trip.booking');
  const earns = Object.values(partners).some(Boolean);
  if (trip.stops.length === 0) return null;
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">
        {t('note')}{' '}
        {earns &&
          t.rich('earns', {
            a: (text) => (
              <Link href="/disclosure" className="underline font-semibold text-[var(--terracotta-dim)]">
                {text}
              </Link>
            ),
          })}
      </p>
      <ul aria-label={t('title')} className="divide-y divide-[var(--border-subtle)]">
        {trip.stops.map((stop, i) => {
          const { city, nights, arrival, departure } = stop;
          const stay = nights > 0 && stayLink(city, { checkIn: arrival, checkOut: departure, travellers: trip.travellers }, partners);
          const tickets = ticketsLink(city, partners);
          // The way from this town to the next, if there is one.
          const leg = trip.legs[i];
          const next = trip.stops[i + 1];
          const travel = leg && isTravel(trip, leg) && travelLink(leg.mode, city, next.city, leg.depart?.date ?? departure);
          return (
            <li key={stop.id} className="py-1">
              <Row>
                {stay && <Outside to={stay}>{t('stay', { city: city.name, site: stay.site })}</Outside>}
                <Outside to={tickets}>{t('tickets', { city: city.name, site: tickets.site })}</Outside>
                {travel && <Outside to={travel}>{t('travel', { ...legNames(trip, leg), site: travel.site })}</Outside>}
              </Row>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const Row = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap gap-x-5 px-1">{children}</div>;

function Outside({ to, children }: { to: OutsideLink; children: React.ReactNode }) {
  return (
    <a
      href={to.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-[var(--terracotta-dim)] hover:underline break-words"
    >
      {children}
      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden />
    </a>
  );
}

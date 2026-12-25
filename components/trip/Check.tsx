import { ArrowRight, CircleAlert, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { PlacesCredit } from '@/components/catalogue/PlacesNote';
import { Button } from '@/components/ui/Button';
import { WhenLoaded } from '@/components/ui/Feedback';
import { MORE_LINK } from '@/components/ui/Page';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import { useGet, useKept } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { tripPath } from '@/lib/client/useTrip';
import { FINDING_LEVELS, type Finding, type FindingLevel, type FindingPlace, type NotChecked, type TripCheck } from '@/lib/domain/check';
import type { LocalMoment } from '@/lib/domain/travel';
import type { TripView } from '@/lib/domain/types';
import { useDateName } from './days';
import { tabPage } from './tabPage';
import type { TabProps } from './TripPage';

const ICONS: Record<FindingLevel, LucideIcon> = { problem: CircleAlert, warning: TriangleAlert, note: Info };

/** Governments that describe the entry rules of other countries, each for its own citizens. */
const GOVERNMENTS = [
  { name: 'Australia', href: 'https://www.smartraveller.gov.au/destinations' },
  { name: 'Canada', href: 'https://travel.gc.ca/travelling/advisories' },
  { name: 'United Kingdom', href: 'https://www.gov.uk/foreign-travel-advice' },
  { name: 'United States', href: 'https://travel.state.gov/en/international-travel/travel-advisories.html' },
];
const SCHENGEN_CALCULATOR = 'https://home-affairs.ec.europa.eu/policies/schengen/schengen-visas/short-stay-calculator_en';

const outside = (href: string) =>
  function OutsideLink(text: ReactNode) {
    return (
      <a href={href} target="_blank" rel="noopener" className="underline">
        {text}
      </a>
    );
  };
const HOLIDAY_LINKS = {
  list: outside('https://github.com/commenthol/date-holidays'),
  licence: outside('https://creativecommons.org/licenses/by-sa/4.0/'),
};

// Only loaded with this tab.

/** What may go wrong on the trip. The server looks for it again after every change. */
export function Check(props: TabProps) {
  const { trip } = props;
  const loaded = useKept(useGet<TripCheck>([...queryKeys.trips, 'check', trip.id, trip.version], `${tripPath(trip.id)}/check`));
  return (
    <>
      <WhenLoaded of={loaded}>{(check) => <Result {...props} check={check} />}</WhenLoaded>
    </>
  );
}

function Result({ check: { findings, notChecked }, ...props }: TabProps & { check: TripCheck }) {
  const t = useTranslations('tripCheck');
  const { trip } = props;
  const open = findings.filter(({ dismissed }) => !dismissed);
  const dismissed = findings.filter((finding) => finding.dismissed);
  const entry = open.filter(({ code }) => code === 'entry');
  const listed = open.filter(({ code }) => code !== 'entry');
  const numbers = (of: Finding[]) => {
    const count = (wanted: FindingLevel) => of.filter(({ level }) => level === wanted).length;
    const [problems, warnings] = [count('problem'), count('warning')];
    return {
      total: problems + warnings,
      texts: { problems: t('problems', { count: problems }), warnings: t('warnings', { count: warnings }) },
    };
  };
  const [now, before] = [numbers(listed), numbers(dismissed)];
  const showsPlaces = findings.some(({ place }) => place?.kind === 'activity');
  return (
    <div className="space-y-8">
      <Panel title={t('title')}>
        <p className="text-sm text-[var(--text-secondary)]">
          {now.total > 0 ? t('summary', now.texts) : before.total > 0 ? t('onlyDismissed', before.texts) : t('clean')}
        </p>
        {FINDING_LEVELS.map((level) => (
          <Findings key={level} {...props} title={t(`levels.${level}`)} findings={listed.filter((each) => each.level === level)} />
        ))}
        {showsPlaces && <PlacesCredit of={trip.stops.flatMap(({ activities }) => activities)} hours />}
      </Panel>
      {entry.length > 0 && (
        <Panel title={t('entry.title')}>
          <p className="text-sm text-[var(--text-secondary)]">{t('entry.text')}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {GOVERNMENTS.map(({ name, href }) => (
              <li key={href}>{outside(href)(name)}</li>
            ))}
          </ul>
          <p className="text-sm text-[var(--text-muted)]">{t('entry.other')}</p>
          <Findings {...props} findings={entry} />
        </Panel>
      )}
      <Scope trip={props.trip} notChecked={notChecked} />
      {dismissed.length > 0 && (
        <details className="panel">
          <summary className="cursor-pointer font-semibold text-[var(--deep-forest)]">{t('dismissed', { count: dismissed.length })}</summary>
          <Findings {...props} findings={dismissed} />
        </details>
      )}
    </div>
  );
}

function Findings({ title, findings, ...props }: Omit<TabProps, 'me'> & { title?: string; findings: TripCheck['findings'] }) {
  if (findings.length === 0) return null;
  return (
    <section>
      {title && <h3 className="font-display text-lg font-bold text-[var(--deep-forest)]">{title}</h3>}
      <ul className="divide-y divide-[var(--border-subtle)]">
        {findings.map((finding) => (
          <Row key={finding.key} {...props} finding={finding} />
        ))}
      </ul>
    </section>
  );
}

function Row({ trip, edit, finding }: Omit<TabProps, 'me'> & { finding: TripCheck['findings'][number] }) {
  const t = useTranslations('tripCheck');
  const dateName = useDateName(trip);
  const text = useFindingText(trip)(finding);
  const textId = useId();
  const { key, level, code, date, place, dismissed } = finding;
  const Icon = ICONS[level];
  // What was found is loaded again with the answer.
  const toggle = () =>
    edit.run({
      method: 'PUT',
      path: '/check/dismissed',
      target: key,
      body: { key, dismissed: !dismissed },
      text: t(dismissed ? 'edit.restore' : 'edit.dismiss', { finding: text }),
    });
  const dismiss = code === 'entry' ? t('entry.done') : t('dismiss');
  return (
    <li className="flex gap-3 py-4 text-sm">
      <Icon className={`w-5 h-5 shrink-0 ${level === 'note' ? 'text-[var(--text-muted)]' : 'text-[var(--terracotta)]'}`} aria-hidden />
      <div className="flex-1 min-w-0 space-y-1">
        {code !== 'entry' && <p className="text-xs text-[var(--text-muted)]">{date ? dateName(date) : t('wholeTrip')}</p>}
        <p id={textId} dir="auto" className="break-words text-[var(--deep-forest)]">{text}</p>
        {code === 'schengen' && <p>{outside(SCHENGEN_CALCULATOR)(t('calculator'))}</p>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {place && (
            <Link href={hrefOf(trip, place)} aria-describedby={textId} className={MORE_LINK}>
              {t(`open.${place.kind}`)} <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          )}
          {canEdit(trip) && (
            <Button
              variant="outline"
              busy={edit.status === 'saving'}
              aria-describedby={textId}
              onClick={() => void toggle()}
            >
              {dismissed ? t('restore') : dismiss}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function hrefOf(trip: TripView, place: FindingPlace): string {
  const tripId = trip.id;
  switch (place.kind) {
    case 'cities':
      return tabPage(tripId, 'destinations');
    case 'budget':
      return tabPage(tripId, 'budget');
    case 'leg':
      return `${tabPage(tripId, 'destinations')}#leg-${place.stopId}`;
    case 'activity':
      return `${tabPage(tripId, 'itinerary')}#activity-${place.id}`;
    case 'day':
      // Viewers have no list to add from.
      if (!canEdit(trip)) return tabPage(tripId, 'itinerary');
      return tabPage(tripId, 'activities', { stop: place.stopId, day: String(place.day) });
  }
}

/** Findings name countries in English; this names one of the trip's in the page's language. */
function useCountryNames({ stops }: TripView): (stored: string) => string {
  const { countryName } = useFormats();
  return (stored) => countryName(stops.find(({ city }) => city.countryName === stored)?.city.countryCode, stored);
}

function useFindingText(trip: TripView): (finding: Finding) => string {
  const countryName = useCountryNames(trip);
  const { formatDate, formatDuration, formatMoney } = useFormats();
  const t = useTranslations('tripCheck.findings');
  const entry = useTranslations('tripCheck.entry');
  const inWords = ({ date, time }: LocalMoment) => `${formatDate(date, 'day')}, ${time}`;
  return (finding) => {
    switch (finding.code) {
      case 'fullDay':
      case 'overfullDay':
        return t(finding.code, { duration: formatDuration(finding.minutes) });
      case 'clash':
        return t('clash', { name: finding.name, other: finding.other, time: finding.time });
      case 'clashOnTheWay': {
        const { name, to, time, other, from } = finding;
        return t('clashOnTheWay', { name, to, time, other, from });
      }
      case 'beforeArrival':
        return t('beforeArrival', { name: finding.name, city: finding.city, arrive: inWords(finding.arrive) });
      case 'afterDeparture':
        return t('afterDeparture', { name: finding.name, city: finding.city, depart: inWords(finding.depart) });
      case 'beforeDeparture':
        return t('beforeDeparture', { name: finding.name, city: finding.city, from: finding.from, depart: inWords(finding.depart) });
      case 'afterArrival':
        return t('afterArrival', { name: finding.name, city: finding.city, to: finding.to, arrive: inWords(finding.arrive) });
      case 'closed':
      case 'closesEarly':
        return t(finding.code, { name: finding.name, hours: finding.hours });
      case 'longLeg': {
        const { from, to, minutes, nights } = finding;
        return t('longLeg', { from, to, duration: formatDuration(minutes), nights });
      }
      case 'legTimes':
        return t('legTimes', { from: finding.from, to: finding.to });
      case 'emptyStop':
        return t('emptyStop', { city: finding.city });
      case 'emptyDays':
        return t('emptyDays', { city: finding.city, count: finding.count });
      case 'overTarget':
        return t('overTarget', { amount: formatMoney(finding.minor, finding.currency) });
      case 'unplannedNights':
      case 'unpricedActivities':
      case 'unpricedTravel':
        return t(finding.code, { count: finding.count });
      case 'schengen':
        return t('schengen', { days: finding.days });
      case 'holiday':
        return t('holiday', { name: finding.name, country: countryName(finding.country) });
      case 'entry':
        return entry('country', { country: countryName(finding.country) });
    }
  };
}

const CHECKED = ['days', 'clashes', 'hours', 'holidays', 'travel', 'unplanned', 'budget', 'schengen'] as const;
const NEVER_CHECKED = ['regions', 'entry', 'events', 'routes'] as const;

/** So that nobody takes an empty list for a promise. */
function Scope({ trip, notChecked }: { trip: TripView; notChecked: NotChecked }) {
  const countryName = useCountryNames(trip);
  const { hours, durations } = notChecked;
  const holidays = notChecked.holidays.map(countryName);
  const incompleteHolidays = notChecked.incompleteHolidays.map(countryName);
  const t = useTranslations('tripCheck.scope');
  const credit = useTranslations('tripCheck');
  const missing = [
    hours > 0 && t('hours', { count: hours }),
    durations > 0 && t('durations', { count: durations }),
    holidays.length > 0 && t('holidays', { countries: holidays.join(', ') }),
    incompleteHolidays.length > 0 && t('incompleteHolidays', { countries: incompleteHolidays.join(', ') }),
  ].filter((text) => text !== false);
  const knowsHolidays = holidays.length + incompleteHolidays.length === 0;
  return (
    <Panel title={t('title')}>
      <div className="grid sm:grid-cols-2 gap-6 text-sm text-[var(--text-secondary)]">
        <Texts title={t('yes')} texts={CHECKED.map((name) => t(`checked.${name === 'holidays' && !knowsHolidays ? 'someHolidays' : name}`))} />
        <Texts title={t('no')} texts={[...missing, ...NEVER_CHECKED.map((name) => t(`always.${name}`))]} />
      </div>
      <p className="text-xs text-[var(--text-muted)]">{credit.rich('holidayCredit', HOLIDAY_LINKS)}</p>
    </Panel>
  );
}

function Texts({ title, texts }: { title: string; texts: string[] }) {
  return (
    <section className="space-y-2">
      <h3 className="font-display text-lg font-bold text-[var(--deep-forest)]">{title}</h3>
      <ul className="list-disc pl-5 space-y-1">
        {texts.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </section>
  );
}

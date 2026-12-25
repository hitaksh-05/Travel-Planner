'use client';

import { CalendarDays, ClipboardCheck, Compass, Map, MapPin, Share2, Sparkles, Users, Wallet, type LucideIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { lazy, Suspense, type ComponentType } from 'react';
import { NotFoundPage } from '@/components/shell/NotFoundPage';
import { LoadError, Loading } from '@/components/ui/Feedback';
import { Page } from '@/components/ui/Page';
import { Tabs } from '@/components/ui/Tabs';
import { ApiError } from '@/lib/client/api';
import { canEdit } from '@/lib/client/access';
import { useMe } from '@/lib/client/queries';
import { useTrip } from '@/lib/client/useTrip';
import { useTripEdit, type TripEditor } from '@/lib/client/useTripEdit';
import type { Me, TripView } from '@/lib/domain/types';
import { Budget } from './Budget';
import { Header } from './Header';
import { Overview } from './Overview';
import { ConfirmEdit, Saving } from './Saving';
import { tabPage } from './tabPage';

/** What every tab gets. */
export interface TabProps {
  me: Me;
  /** With the edits that are still being saved. */
  trip: TripView;
  edit: TripEditor;
}

// Only loaded for their tabs, so that a trip opens fast. Leaflet and what does the dragging are the largest.
const Activities = lazy(() => import('./Activities').then(({ Activities }) => ({ default: Activities })));
const Destinations = lazy(() => import('./Destinations').then(({ Destinations }) => ({ default: Destinations })));
const Group = lazy(() => import('./Group').then(({ Group }) => ({ default: Group })));
const Itinerary = lazy(() => import('./Itinerary').then(({ Itinerary }) => ({ default: Itinerary })));
const Check = lazy(() => import('./Check').then(({ Check }) => ({ default: Check })));
const MapTab = lazy(() => import('./MapTab').then(({ MapTab }) => ({ default: MapTab })));
const Share = lazy(() => import('./Share').then(({ Share }) => ({ default: Share })));

// A new tab needs a line here and its name in messages/en.json.
const TABS = {
  overview: { icon: Compass, Content: Overview },
  destinations: { icon: MapPin, Content: Destinations },
  activities: { icon: Sparkles, Content: Activities },
  itinerary: { icon: CalendarDays, Content: Itinerary },
  budget: { icon: Wallet, Content: Budget },
  map: { icon: Map, Content: MapTab },
  check: { icon: ClipboardCheck, Content: Check },
  group: { icon: Users, Content: Group },
  share: { icon: Share2, Content: Share },
} satisfies Record<string, { icon: LucideIcon; Content: ComponentType<TabProps> }>;
export type TabName = keyof typeof TABS;
const TAB_NAMES = Object.keys(TABS) as TabName[];

/** One trip. `?tab=` says which part of it. */
export function TripPage({ id }: { id: string }) {
  const { trip, error, retry } = useTrip(id);
  const { me } = useMe();
  const edit = useTripEdit(id);
  if (error instanceof ApiError && error.code === 'NOT_FOUND') return <NotFoundPage />;
  if (!trip || !me) return <Page>{error ? <LoadError error={error} retry={retry} /> : <Loading />}</Page>;
  return <Loaded me={me} trip={edit.show(trip)} edit={edit} />;
}

function Loaded(props: TabProps) {
  const t = useTranslations('trip');
  const { trip, edit } = props;
  const asked = useSearchParams().get('tab');
  // Adding is all that the list of activities is for.
  const names = canEdit(trip) ? TAB_NAMES : TAB_NAMES.filter((name) => name !== 'activities');
  const current = names.find((name) => name === asked) ?? 'overview';
  const { Content } = TABS[current];
  return (
    <>
      <Header trip={trip} />
      <Page>
        <Tabs
          label={t('sections')}
          tabs={names.map((name) => ({
            href: tabPage(trip.id, name),
            label: t(`tabs.${name}`),
            icon: TABS[name].icon,
            current: name === current,
          }))}
        />
        {!canEdit(trip) && <p className="text-sm text-[var(--text-muted)]">{t('viewing')}</p>}
        <Saving edit={edit} />
        <Suspense key={current} fallback={<Loading />}>
          <Content {...props} />
        </Suspense>
      </Page>
      {edit.confirm && <ConfirmEdit details={edit.confirm} trip={trip} edit={edit} />}
    </>
  );
}

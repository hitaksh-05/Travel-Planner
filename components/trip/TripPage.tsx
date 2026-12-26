'use client';

import { CalendarDays, ClipboardCheck, Compass, HandCoins, Map, MapPin, MessageCircle, Share2, Sparkles, Users, Wallet, type LucideIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { NotFoundPage } from '@/components/shell/NotFoundPage';
import { LoadError, Loading } from '@/components/ui/Feedback';
import { Page } from '@/components/ui/Page';
import { Tabs } from '@/components/ui/Tabs';
import { ApiError } from '@/lib/client/api';
import { canEdit } from '@/lib/client/access';
import { removeSaved } from '@/lib/client/offline';
import { useMe } from '@/lib/client/queries';
import { useTrip } from '@/lib/client/useTrip';
import { useTripEdit, type TripEditor } from '@/lib/client/useTripEdit';
import type { Partners } from '@/lib/domain/booking';
import type { Me, TripView } from '@/lib/domain/types';
import { Header } from './Header';
import { Offline } from './Offline';
import { Overview } from './Overview';
import { Saving } from './Saving';
import { tabPage } from './tabPage';

/** What every tab gets. */
export interface TabProps {
  me: Me;
  /** With the edits that are still being saved. */
  trip: TripView;
  edit: TripEditor;
  /** Affiliate accounts that are set up. */
  partners?: Partners;
}

// Only loaded for their tabs, so that a trip opens fast. Leaflet and what does the dragging are the largest.
const Activities = lazy(() => import('./Activities').then(({ Activities }) => ({ default: Activities })));
const Assistant = lazy(() => import('./Assistant').then(({ Assistant }) => ({ default: Assistant })));
const Destinations = lazy(() => import('./Destinations').then(({ Destinations }) => ({ default: Destinations })));
const Group = lazy(() => import('./Group').then(({ Group }) => ({ default: Group })));
const Itinerary = lazy(() => import('./Itinerary').then(({ Itinerary }) => ({ default: Itinerary })));
const Budget = lazy(() => import('./Budget').then(({ Budget }) => ({ default: Budget })));
// Asked for rarely.
const ConfirmEdit = lazy(() => import('./ConfirmEdit'));
const Split = lazy(() => import('./Split').then(({ Split }) => ({ default: Split })));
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
  split: { icon: HandCoins, Content: Split },
  map: { icon: Map, Content: MapTab },
  check: { icon: ClipboardCheck, Content: Check },
  group: { icon: Users, Content: Group },
  assistant: { icon: MessageCircle, Content: Assistant },
  share: { icon: Share2, Content: Share },
} satisfies Record<string, { icon: LucideIcon; Content: ComponentType<TabProps> }>;
export type TabName = keyof typeof TABS;
const TAB_NAMES = Object.keys(TABS) as TabName[];

/** One trip. `?tab=` says which part of it. `assistant`: whether this site has one. */
export function TripPage({ id, assistant = false, partners }: { id: string; assistant?: boolean; partners?: Partners }) {
  const { trip, error, retry } = useTrip(id);
  const { me } = useMe();
  const edit = useTripEdit(id);
  const gone = error instanceof ApiError && error.code === 'NOT_FOUND';
  useEffect(() => {
    if (gone) removeSaved(id);
  }, [gone, id]);
  if (gone) return <NotFoundPage />;
  if (!trip || !me) return <Page>{error ? <LoadError error={error} retry={retry} /> : <Loading />}</Page>;
  return <Loaded server={trip} me={me} trip={edit.show(trip)} edit={edit} assistant={assistant} partners={partners} />;
}

/** `server`: the trip without the edits that are still being saved. */
function Loaded({ assistant, server, ...props }: TabProps & { assistant: boolean; server: TripView }) {
  const t = useTranslations('trip');
  const { trip, edit } = props;
  const asked = useSearchParams().get('tab');
  // Adding is all that the list of activities is for.
  const hidden: TabName[] = [...(canEdit(trip) ? [] : ['activities' as const]), ...(assistant ? [] : ['assistant' as const])];
  const names = TAB_NAMES.filter((name) => !hidden.includes(name));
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
        <Offline trip={server} userId={props.me.id}>
          <Suspense key={current} fallback={<Loading />}>
            <Content {...props} />
          </Suspense>
        </Offline>
      </Page>
      <Suspense>{edit.confirm && <ConfirmEdit details={edit.confirm} trip={trip} edit={edit} />}</Suspense>
    </>
  );
}

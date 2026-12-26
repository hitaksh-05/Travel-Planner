'use client';

import { Bookmark, User, Users } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { lazy, Suspense } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { LoadError, Loading } from '@/components/ui/Feedback';
import { Sky } from '@/components/ui/Sky';
import { Page, PageTitle } from '@/components/ui/Page';
import { Panel } from '@/components/ui/Panel';
import { LanguageSelect } from '@/components/shell/LanguageSelect';
import { Tabs } from '@/components/ui/Tabs';
import { useMe, useToggleSaved } from '@/lib/client/queries';
import type { Me } from '@/lib/domain/types';
import { DeleteAccount } from './DeleteAccount';
import { DetailsForm } from './DetailsForm';
import { EmailForm } from './EmailForm';
import { PasswordForm } from './PasswordForm';

// Only loaded for their tabs. The saved places use the texts of cities and journeys.
const SavedPlaces = lazy(() => import('./SavedPlaces').then(({ SavedPlaces }) => ({ default: SavedPlaces })));

const Friends = lazy(() => import('./Friends').then(({ Friends }) => ({ default: Friends })));

/** `?tab=saved` shows what the person saved, `?tab=friends` their friends. */
export function Profile() {
  const t = useTranslations('profile');
  const { me, error, retry } = useMe();
  if (me) return <Loaded me={me} />;
  return (
    <Page narrow>
      <PageTitle title={t('title')} />
      {error ? <LoadError error={error} retry={retry} /> : <Loading />}
    </Page>
  );
}

function Loaded({ me }: { me: Me }) {
  const t = useTranslations('profile');
  const nav = useTranslations('nav');
  const tab = useSearchParams().get('tab');
  const saved = tab === 'saved';
  const friends = tab === 'friends';
  const count = useToggleSaved('city').keys.length + useToggleSaved('itinerary').keys.length;
  return (
    <Page narrow={!saved}>
      <Sky city="manali">
        <div className="flex items-center gap-5 min-w-0">
        <Avatar name={me.name} photoUrl={me.photoUrl} className="w-20 h-20 text-2xl font-display !rounded-2xl" />
        <div className="min-w-0">
          <h1 dir="auto" className="sky-title sky-name">
            {me.name}
          </h1>
          <p className="text-sm break-words">{me.email}</p>
        </div>
        </div>
      </Sky>
      <Tabs
        label={t('sections')}
        tabs={[
          { href: '/profile', label: t('tabs.account'), icon: User, current: !saved && !friends },
          { href: '/profile?tab=friends', label: t('tabs.friends'), icon: Users, current: friends },
          { href: '/profile?tab=saved', label: t('tabs.saved', { count }), icon: Bookmark, current: saved },
        ]}
      />
      {saved || friends ? (
        <Suspense fallback={<Loading />}>{saved ? <SavedPlaces /> : <Friends me={me} />}</Suspense>
      ) : (
        <div className="space-y-6">
          <DetailsForm me={me} />
          <Panel title={nav('language')}>
            <p className="text-sm text-[var(--text-muted)]">{t('languageHint')}</p>
            <LanguageSelect />
          </Panel>
          <EmailForm me={me} />
          <PasswordForm />
          <DeleteAccount />
        </div>
      )}
    </Page>
  );
}

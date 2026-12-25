'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { CityCard } from '@/components/catalogue/CityCard';
import { ItineraryCard } from '@/components/catalogue/ItineraryCard';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, WhenLoaded } from '@/components/ui/Feedback';
import { SectionTitle } from '@/components/ui/Page';
import { useItineraries, useSavedCities, useToggleSaved, type Loaded } from '@/lib/client/queries';

export function SavedPlaces() {
  const t = useTranslations('profile.saved');
  return (
    <div className="space-y-12">
      <Saved
        kind="city"
        title={t('cities')}
        list={useSavedCities()}
        show={(city) => <CityCard key={city.key} city={city} heading="h3" />}
        nothing={{ title: t('noCities'), text: t('noCitiesText'), href: '/explore', link: t('explore') }}
      />
      <Saved
        kind="itinerary"
        title={t('itineraries')}
        list={useItineraries()}
        show={(itinerary) => <ItineraryCard key={itinerary.key} itinerary={itinerary} heading="h3" />}
        nothing={{ title: t('noItineraries'), text: t('noItinerariesText'), href: '/itineraries', link: t('browse') }}
      />
    </div>
  );
}

interface SavedProps<T> {
  kind: 'city' | 'itinerary';
  title: string;
  /** Those that are saved, and maybe others. */
  list: Loaded<T[]>;
  show(item: T): ReactNode;
  nothing: { title: string; text: string; href: string; link: string };
}

function Saved<T extends { key: string }>({ kind, title, list, show, nothing }: SavedProps<T>) {
  const { isSaved } = useToggleSaved(kind);
  return (
    <section className="space-y-6">
      <SectionTitle title={title} />
      <WhenLoaded of={list}>
        {(items) => {
          const saved = items.filter(({ key }) => isSaved(key));
          if (saved.length > 0) return <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">{saved.map(show)}</div>;
          return (
            <EmptyState title={nothing.title}>
              <p>{nothing.text}</p>
              <Link href={nothing.href} className={buttonClass('dark')}>
                {nothing.link}
              </Link>
            </EmptyState>
          );
        }}
      </WhenLoaded>
    </section>
  );
}

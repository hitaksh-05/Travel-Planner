'use client';

import { ArrowRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { SaveButton } from '@/components/catalogue/SaveButton';
import { useFormats } from '@/lib/client/useFormats';
import type { DetailProps } from './CityDetail';
import type { LandingCity } from './data';
import { prefersLessMotion } from './motion';
import { Photo } from './Photo';

/** Eight cities as cards. Pressing one opens more about it over the page; Back closes that again. */
export function Popular({ cities }: { cities: LandingCity[] }) {
  const t = useTranslations('landing.popular');
  const [open, setOpen] = useState<string | null>(null);
  const [from, setFrom] = useState<HTMLElement | null>(null);
  const [Detail, setDetail] = useState<ComponentType<DetailProps> | null>(null);

  useEffect(() => {
    const onBack = () => setOpen(null);
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  const show = async (key: string, photo: HTMLElement | null) => {
    const { CityDetail } = await import('./CityDetail');
    window.history.pushState(null, '', '#city');
    setDetail(() => CityDetail);
    setFrom(photo);
    setOpen(key);
  };
  const city = cities.find(({ key }) => key === open);

  return (
    <section id="explore" className="stays">
      <div className="stays-head">
        <div>
          <p className="eyebrow mb-2">{t('eyebrow')}</p>
          <h2 className="stays-title font-display">{t('title')}</h2>
        </div>
        <Link href="/explore" className="see-all">
          {t('all')}
          <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </div>
      <CityCards
        cities={cities}
        onOpen={(key, card) => void show(key, card.querySelector<HTMLElement>('.photo'))}
      />
      <p className="mt-6 text-sm text-[var(--muted)]">{t('estimate')}</p>
      {city && Detail && (
        <Detail
          city={city}
          from={from}
          others={cities.filter(({ key }) => key !== city.key).slice(0, 4)}
          onChoose={(key) => {
            setFrom(null);
            setOpen(key);
          }}
          onClose={() => window.history.back()}
        />
      )}
    </section>
  );
}

/** Cards that rise into place, one column after another, as they are scrolled to. */
export function CityCards({ cities, onOpen }: { cities: LandingCity[]; onOpen(key: string, card: HTMLElement): void }) {
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // Without these the cards simply stand there.
    if (prefersLessMotion() || !('IntersectionObserver' in window)) return;
    const items = [...list.current!.children] as HTMLElement[];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-seen', '');
        observer.unobserve(entry.target);
      }
    });
    list.current!.setAttribute('data-armed', '');
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <ul ref={list} className="city-grid">
      {cities.map((city, i) => (
        <li key={city.key} style={{ '--column': i % 4 } as CSSProperties}>
          <CityCard city={city} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

export function CityCard({ city, onOpen }: { city: LandingCity; onOpen(key: string, card: HTMLElement): void }) {
  const t = useTranslations('landing.popular');
  const { formatRupees, countryName } = useFormats();
  const { key, name, imageUrl, countryCode, dailyCostInr } = city;
  return (
    <article className="city-card">
      <Photo cityKey={key} src={imageUrl} className="city-card-photo" />
      <p className="city-card-price">{t('daily', { amount: formatRupees(dailyCostInr) })}</p>
      <div className="city-card-text">
        <h3>
          {/* The button covers the whole card, the other one lies on top of it. */}
          <button type="button" aria-haspopup="dialog" className="city-card-open" onClick={(event) => onOpen(key, event.currentTarget.closest('article')!)}>
            {name}
          </button>
        </h3>
        <p>
          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden />
          {countryName(countryCode, city.countryName)}
        </p>
      </div>
      <SaveButton kind="city" itemKey={key} name={name} heart />
    </article>
  );
}

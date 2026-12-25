'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { SaveButton } from '@/components/catalogue/SaveButton';
import { useFormats } from '@/lib/client/useFormats';
import type { DetailProps } from './CityDetail';
import type { LandingCity } from './data';
import { prefersLessMotion } from './motion';
import { Photo } from './Photo';

/** The photo of the pressed card grows into the one of the window, where the browser can do that. */
async function fly(from: HTMLElement | null, change: () => void): Promise<void> {
  if (!from || !document.startViewTransition || prefersLessMotion()) return change();
  from.style.viewTransitionName = 'city-photo';
  await document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    flushSync(change);
  }).finished;
}

/** Eight cities as cards. Pressing one opens more about it over the page; Back closes that again. */
export function Popular({ cities }: { cities: LandingCity[] }) {
  const t = useTranslations('landing.popular');
  const { formatRupees, countryName } = useFormats();
  const [open, setOpen] = useState<string | null>(null);
  const [Detail, setDetail] = useState<ComponentType<DetailProps> | null>(null);

  useEffect(() => {
    const onBack = () => setOpen(null);
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  const show = async (key: string, card: HTMLElement | null) => {
    const { CityDetail } = await import('./CityDetail');
    window.history.pushState(null, '', '#city');
    void fly(card, () => {
      setDetail(() => CityDetail);
      setOpen(key);
    });
  };
  const city = cities.find(({ key }) => key === open);

  return (
    <section id="explore" className="scroll-mt-16 py-20 sm:py-24">
      <div className="max-w-7xl mx-auto px-5 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div>
            <p className="eyebrow mb-3">{t('eyebrow')}</p>
            <h2 className="font-display text-4xl sm:text-5xl leading-tight">{t('title')}</h2>
          </div>
          <Link href="/explore" className="btn-outline">
            {t('all')}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
        <ul className="grid min-[560px]:grid-cols-2 lg:grid-cols-4 gap-6">
          {cities.map(({ key, name, imageUrl, countryCode, countryName: english, dailyCostInr }) => (
            <li key={key} className="reveal">
              <article className="city-card" data-tilt>
                <Photo cityKey={key} src={imageUrl} className="city-card-photo" />
                <div className="city-card-text">
                  <h3 className="font-display text-2xl">
                    {/* The button covers the whole card, the other one lies on top of it. */}
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="city-card-open"
                      onClick={(event) => void show(key, event.currentTarget.closest('article')!.querySelector<HTMLElement>('.photo'))}
                    >
                      {name}
                    </button>
                  </h3>
                  <p className="text-sm text-[var(--muted)]">{countryName(countryCode, english)}</p>
                  <p className="mt-2 text-sm font-semibold">{t('daily', { amount: formatRupees(dailyCostInr) })}</p>
                </div>
                <SaveButton kind="city" itemKey={key} name={name} />
              </article>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-[var(--muted)]">{t('estimate')}</p>
      </div>
      {city && Detail && (
        <Detail
          city={city}
          others={cities.filter(({ key }) => key !== city.key).slice(0, 4)}
          onChoose={setOpen}
          onClose={() => window.history.back()}
        />
      )}
    </section>
  );
}

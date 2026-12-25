import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { useFormats } from '@/lib/client/useFormats';
import { CITIES } from '@/lib/data/cities';
import { DEMO_SHARE_KEY, DEMO_TRIP } from '@/lib/data/demoTrip';
import { ArtLayer } from './CityArt';
import { GlobeStage } from './GlobeStage';
import { Photo } from './Photo';

/** Link to it with `prefetch={false}`: each load counts towards the visitor's limit. */
export const DEMO_PAGE = `/shared/${DEMO_SHARE_KEY}`;
const DEMO_STOPS = DEMO_TRIP.stops.map(({ cityKey, nights, activities }) => ({
  city: CITIES.find(({ key }) => key === cityKey)!,
  nights,
  activities: activities.length,
}));

/** For the part of a title in `<em>`. */
const accent = (color: string) => ({
  em: (text: ReactNode) => (
    <em className="block" style={{ color }}>
      {text}
    </em>
  ),
});
const onLight = accent('var(--rust)');
const H2 = 'font-display text-4xl sm:text-6xl leading-tight';

export function Globe() {
  const t = useTranslations('landing.globe');
  return (
    <section className="globe-section on-dark">
      <div className="max-w-7xl mx-auto px-5 lg:px-8 py-20 grid lg:grid-cols-[1fr_1.15fr] gap-8 items-center">
        <div className="space-y-6 reveal">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h2 className={H2}>{t.rich('title', accent('var(--sun-soft)'))}</h2>
          <p className="text-lg max-w-md text-[var(--night-text)]">{t('text')}</p>
          <Link href="/trips/new" className={buttonClass('primary')}>
            {t('start')}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
        <div className="relative aspect-square w-full max-w-2xl mx-auto">
          <GlobeStage />
        </div>
      </div>
    </section>
  );
}

export function Journey() {
  const { countryName } = useFormats();
  const t = useTranslations('landing.journey');
  return (
    <section id="journey" className="scroll-mt-16 py-24 bg-[var(--paper)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-16">
        <p className="eyebrow mb-4">{t('eyebrow')}</p>
        <h2 className={`${H2} text-[var(--night)]`}>{t.rich('title', onLight)}</h2>
        <p className="mt-4 mb-12 text-lg max-w-xl text-[var(--text-secondary)]">{t('text')}</p>
        <ol className="grid sm:grid-cols-3 gap-6">
          {DEMO_STOPS.map(({ city, nights, activities }, i) => (
            <li key={city.key} className="reveal">
              <div data-tilt className="h-full rounded-3xl overflow-hidden border border-[var(--border-subtle)] bg-white shadow-xl shadow-[rgba(42,31,39,0.08)]">
              <Photo cityKey={city.key} src={city.imageUrl} className="w-full h-44" />
              <div className="p-5">
                <span
                  aria-hidden
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-3 bg-[var(--sun)] text-[var(--ink)]"
                >
                  {i + 1}
                </span>
                <h3 className="font-display text-2xl text-[var(--night)]">{city.name}</h3>
                <p className="text-xs mb-3 text-[var(--rust)]">{countryName(city.countryCode, city.countryName)}</p>
                <p className="text-xs text-[var(--text-muted)]">{t('nights', { count: nights })}</p>
                <p className="text-xs text-[var(--text-muted)]">{t('activities', { count: activities })}</p>
              </div>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-12 text-center space-y-4">
          <p className="text-sm text-[var(--text-muted)]">{t('note')}</p>
          <Link href={DEMO_PAGE} prefetch={false} className={buttonClass('dark')}>
            {t('open')}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Made up, and labelled so. In rupees, over 10 days. */
const TARGET = 100_000;
const COSTS = [
  ['accommodation', 31_200],
  ['transport', 18_040],
  ['activities', 14_760],
  ['food', 12_300],
  ['miscellaneous', 5_740],
] as const;
const TOTAL = COSTS.reduce((sum, [, cost]) => sum + cost, 0);
export function Budget() {
  const { formatMoney } = useFormats();
  const rupees = (amount: number) => formatMoney(amount * 100, 'INR');
  const t = useTranslations('landing.budget');
  const facts = [
    [t('total'), rupees(TOTAL)],
    [t('left'), rupees(TARGET - TOTAL)],
    [t('perDay'), rupees(TOTAL / 10)],
  ];
  return (
    <section className="on-dark py-24 bg-[var(--night)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-16 grid lg:grid-cols-2 gap-16 items-center">
        <div className="space-y-8">
          <div>
            <p className="eyebrow mb-4">{t('eyebrow')}</p>
            <h2 className={`${H2} text-[var(--paper)]`}>{t.rich('title', accent('var(--sun-soft)'))}</h2>
          </div>
          <p className="text-lg leading-relaxed text-[var(--night-text)]">{t('text')}</p>
          <dl className="grid grid-cols-3 gap-4">
            <div className="col-span-3 pb-6 border-b border-[rgba(247,217,198,0.1)]">
              <dt className="eyebrow">{t('target')}</dt>
              <dd className="font-display text-5xl sm:text-6xl font-bold text-[var(--paper)]">{rupees(TARGET)}</dd>
            </div>
            {facts.map(([label, amount]) => (
              <div key={label}>
                <dt className="text-xs text-[var(--night-dim)]">{label}</dt>
                <dd className="font-display text-xl sm:text-2xl font-bold text-[var(--blush)]">{amount}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="reveal rounded-3xl p-6 sm:p-8 space-y-5 bg-[rgba(253,245,239,0.04)] border border-[rgba(247,217,198,0.1)]">
          <p className="eyebrow">{t('example')}</p>
          {COSTS.map(([category, cost]) => {
            const percent = Math.round((cost / TOTAL) * 100);
            return (
              <div key={category} className="space-y-2">
                <p className="flex justify-between text-sm font-medium text-[var(--blush)]">
                  <span>{t(category)}</span>
                  <span>{rupees(cost)}</span>
                </p>
                <div aria-hidden className="h-2 rounded-full bg-[rgba(247,217,198,0.1)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${percent}%`, background: 'linear-gradient(to right, var(--sun), var(--sun-soft))' }}
                  />
                </div>
                <p className="text-xs text-right text-[var(--night-dim)]">{t('share', { percent })}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const DAY = ['breakfast', 'forum', 'lunch', 'vatican', 'dinner'] as const;

export function DayPlan() {
  const t = useTranslations('landing.day');
  return (
    <section className="py-24 bg-[var(--paper)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-16 grid lg:grid-cols-2 gap-12 lg:gap-16 items-start">
        <div>
          <p className="eyebrow mb-4">{t('eyebrow')}</p>
          <h2 className={`${H2} mb-6 text-[var(--night)]`}>{t.rich('title', onLight)}</h2>
          <p className="text-lg leading-relaxed text-[var(--text-secondary)]">{t('text')}</p>
        </div>
        <div>
          <p className="eyebrow mb-4">{t('example')}</p>
          <ol className="space-y-3">
            {DAY.map((item) => (
              <li
                key={item}
                className="reveal flex items-start gap-4 sm:gap-5 p-5 rounded-3xl bg-white border border-[var(--border-subtle)]"
              >
                <span className="font-mono text-sm font-semibold text-[var(--rust)]">{t(`items.${item}.time`)}</span>
                <span aria-hidden className="w-2.5 h-2.5 mt-1.5 shrink-0 rounded-full bg-[var(--sun)]" />
                <div>
                  <p className="font-semibold text-sm">{t(`items.${item}.title`)}</p>
                  <p className="flex items-center gap-2 mt-1 text-xs text-[var(--text-secondary)]">
                    <span className="px-2 py-0.5 rounded-full font-medium bg-[var(--peach)]">
                      {t(`items.${item}.type`)}
                    </span>
                    {t(`items.${item}.duration`)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function Share() {
  const t = useTranslations('landing.share');
  return (
    <section className="on-dark py-24 bg-[var(--night)]">
      <div className="max-w-4xl mx-auto px-6 lg:px-16 text-center">
        <p className="eyebrow mb-6">{t('eyebrow')}</p>
        <h2 className={`${H2} mb-4 text-[var(--paper)]`}>{t.rich('title', accent('var(--blush)'))}</h2>
        <p className="text-lg mb-12 text-[var(--night-text)]">{t('text')}</p>
        <div className="reveal">
        <div data-tilt className="rounded-3xl overflow-hidden mx-auto max-w-lg shadow-2xl text-left bg-[var(--night-mid)] border border-[rgba(247,217,198,0.15)]">
          <Photo cityKey={DEMO_STOPS[0].city.key} src={DEMO_TRIP.coverUrl} className="w-full h-52" />
          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="font-display text-3xl font-bold text-[var(--paper)]">{DEMO_TRIP.title}</h3>
              <p className="text-sm mt-1 text-[var(--sun-soft)]">
                {DEMO_STOPS.map(({ city }) => city.name).join(' · ')}
              </p>
            </div>
            <Link href={DEMO_PAGE} prefetch={false} className={buttonClass('primary', 'w-full')}>
              {t('open')}
            </Link>
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}

export function StartNow() {
  const t = useTranslations('landing.cta');
  return (
    <section className="cta">
      <div className="cta-art art-paris" aria-hidden>
        <ArtLayer scene="paris" layer="far" />
        <ArtLayer scene="paris" layer="middle" />
        <ArtLayer scene="paris" layer="near" />
      </div>
      <div className="relative max-w-3xl mx-auto px-6 text-center space-y-8 reveal">
        <h2 className={`${H2} text-[var(--night)]`}>{t.rich('title', onLight)}</h2>
        <p className="text-lg text-[var(--text-secondary)]">{t('text')}</p>
        <Link href="/signup" className={buttonClass('primary')}>
          {t('start')}
          <ArrowRight className="w-5 h-5" aria-hidden />
        </Link>
        <p className="text-xs text-[var(--text-muted)]">{t('note')}</p>
      </div>
    </section>
  );
}

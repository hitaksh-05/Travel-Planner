import { ArrowRight, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Picture } from '@/components/ui/Picture';
import { useFormats } from '@/lib/client/useFormats';
import { CITIES } from '@/lib/data/cities';
import { DEMO_SHARE_KEY, DEMO_TRIP } from '@/lib/data/demoTrip';
import { GlobeStage } from './GlobeStage';

/** Link to it with `prefetch={false}`: each load counts towards the visitor's limit. */
const DEMO_PAGE = `/shared/${DEMO_SHARE_KEY}`;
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
const onLight = accent('var(--terracotta)');
const onDark = accent('var(--terracotta-on-dark)');
const H2 = 'font-display text-4xl sm:text-6xl font-bold leading-tight tracking-tight';

export function Hero() {
  const t = useTranslations('landing.hero');
  return (
    <section className="on-dark relative min-h-screen overflow-hidden bg-[var(--deep-forest)]">
      <GlobeStage />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to bottom, transparent 75%, #10261F), radial-gradient(ellipse at center, rgba(16,38,31,0.35) 40%, rgba(16,38,31,0.85) 100%)',
        }}
      />
      <div className="relative flex flex-col items-center justify-center min-h-screen text-center px-6 pt-24 pb-28 animate-fade-up">
        <p className="eyebrow mb-6">{t('eyebrow')}</p>
        <h1 className="font-display text-5xl sm:text-8xl lg:text-[7rem] font-bold leading-[0.95] tracking-tight mb-6 text-[var(--warm-ivory)]">
          {t.rich('title', { em: (text) => <span className="block text-[var(--soft-sand)]">{text}</span> })}
        </h1>
        <p className="text-base sm:text-lg max-w-xl leading-relaxed mb-10 text-[#CFC2A8]">{t('text')}</p>
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <Link href="/signup" className={buttonClass('primary')}>
            {t('start')}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
          <Link href={DEMO_PAGE} prefetch={false} className={buttonClass('ghost')}>
            {t('demo')}
          </Link>
        </div>
        <a href="#explore" className="absolute bottom-8 flex flex-col items-center gap-1 text-[#B9AD97]">
          <span className="text-xs tracking-widest uppercase">{t('scroll')}</span>
          <ChevronDown className="w-5 h-5" aria-hidden />
        </a>
      </div>
    </section>
  );
}

export function Journey() {
  const { countryName } = useFormats();
  const t = useTranslations('landing.journey');
  return (
    <section id="journey" className="scroll-mt-16 py-24 bg-[var(--warm-ivory)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-16">
        <p className="eyebrow mb-4">{t('eyebrow')}</p>
        <h2 className={`${H2} text-[var(--deep-forest)]`}>{t.rich('title', onLight)}</h2>
        <p className="mt-4 mb-12 text-lg max-w-xl text-[var(--text-secondary)]">{t('text')}</p>
        <ol className="grid sm:grid-cols-3 gap-6">
          {DEMO_STOPS.map(({ city, nights, activities }, i) => (
            <li key={city.key} className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-white">
              <Picture src={city.imageUrl} alt="" className="w-full h-36" />
              <div className="p-5">
                <span
                  aria-hidden
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-3 bg-[var(--terracotta)] text-[var(--warm-ivory)]"
                >
                  {i + 1}
                </span>
                <h3 className="font-display text-2xl font-bold text-[var(--deep-forest)]">{city.name}</h3>
                <p className="text-xs mb-3 text-[var(--terracotta)]">{countryName(city.countryCode, city.countryName)}</p>
                <p className="text-xs text-[var(--text-muted)]">{t('nights', { count: nights })}</p>
                <p className="text-xs text-[var(--text-muted)]">{t('activities', { count: activities })}</p>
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
    <section className="on-dark py-24 bg-[var(--deep-forest)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-16 grid lg:grid-cols-2 gap-16 items-center">
        <div className="space-y-8">
          <div>
            <p className="eyebrow mb-4">{t('eyebrow')}</p>
            <h2 className={`${H2} text-[var(--warm-ivory)]`}>{t.rich('title', onDark)}</h2>
          </div>
          <p className="text-lg leading-relaxed text-[#CFC2A8]">{t('text')}</p>
          <dl className="grid grid-cols-3 gap-4">
            <div className="col-span-3 pb-6 border-b border-[rgba(216,200,170,0.1)]">
              <dt className="eyebrow">{t('target')}</dt>
              <dd className="font-display text-5xl sm:text-6xl font-bold text-[var(--warm-ivory)]">{rupees(TARGET)}</dd>
            </div>
            {facts.map(([label, amount]) => (
              <div key={label}>
                <dt className="text-xs text-[#B9AD97]">{label}</dt>
                <dd className="font-display text-xl sm:text-2xl font-bold text-[var(--soft-sand)]">{amount}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="rounded-3xl p-6 sm:p-8 space-y-5 bg-[rgba(245,241,232,0.04)] border border-[rgba(216,200,170,0.1)]">
          <p className="eyebrow">{t('example')}</p>
          {COSTS.map(([category, cost]) => {
            const percent = Math.round((cost / TOTAL) * 100);
            return (
              <div key={category} className="space-y-2">
                <p className="flex justify-between text-sm font-medium text-[var(--soft-sand)]">
                  <span>{t(category)}</span>
                  <span>{rupees(cost)}</span>
                </p>
                <div aria-hidden className="h-2 rounded-full bg-[rgba(216,200,170,0.1)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${percent}%`, background: 'linear-gradient(to right, #B86B4B, #D8A87A)' }}
                  />
                </div>
                <p className="text-xs text-right text-[#B9AD97]">{t('share', { percent })}</p>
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
    <section className="py-24 bg-[var(--warm-ivory)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-16 grid lg:grid-cols-2 gap-12 lg:gap-16 items-start">
        <div>
          <p className="eyebrow mb-4">{t('eyebrow')}</p>
          <h2 className={`${H2} mb-6 text-[var(--deep-forest)]`}>{t.rich('title', onLight)}</h2>
          <p className="text-lg leading-relaxed text-[var(--text-secondary)]">{t('text')}</p>
        </div>
        <div>
          <p className="eyebrow mb-4">{t('example')}</p>
          <ol className="space-y-3">
            {DAY.map((item) => (
              <li
                key={item}
                className="flex items-start gap-4 sm:gap-5 p-5 rounded-2xl bg-white border border-[var(--border-subtle)]"
              >
                <span className="font-mono text-sm font-semibold text-[var(--terracotta)]">{t(`items.${item}.time`)}</span>
                <span aria-hidden className="w-2.5 h-2.5 mt-1.5 shrink-0 rounded-full bg-[var(--terracotta)]" />
                <div>
                  <p className="font-semibold text-sm">{t(`items.${item}.title`)}</p>
                  <p className="flex items-center gap-2 mt-1 text-xs text-[var(--text-secondary)]">
                    <span className="px-2 py-0.5 rounded-full font-medium bg-[var(--sand-light)]">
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
    <section className="on-dark py-24 bg-[var(--deep-forest)]">
      <div className="max-w-4xl mx-auto px-6 lg:px-16 text-center">
        <p className="eyebrow mb-6">{t('eyebrow')}</p>
        <h2 className={`${H2} mb-4 text-[var(--warm-ivory)]`}>{t.rich('title', accent('var(--soft-sand)'))}</h2>
        <p className="text-lg mb-12 text-[#CFC2A8]">{t('text')}</p>
        <div className="rounded-3xl overflow-hidden mx-auto max-w-lg shadow-2xl text-left border border-[rgba(216,200,170,0.15)]">
          <Picture src={DEMO_TRIP.coverUrl} alt="" className="w-full h-52" />
          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="font-display text-3xl font-bold text-[var(--warm-ivory)]">{DEMO_TRIP.title}</h3>
              <p className="text-sm mt-1 text-[var(--terracotta-on-dark)]">
                {DEMO_STOPS.map(({ city }) => city.name).join(' · ')}
              </p>
            </div>
            <Link href={DEMO_PAGE} prefetch={false} className={buttonClass('primary', 'w-full')}>
              {t('open')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StartNow() {
  const t = useTranslations('landing.cta');
  return (
    <section className="py-28 bg-[var(--warm-ivory)]">
      <div className="max-w-3xl mx-auto px-6 text-center space-y-8">
        <h2 className={`${H2} text-[var(--deep-forest)]`}>{t.rich('title', onLight)}</h2>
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

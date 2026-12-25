'use client';

import { ArrowRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useFormats } from '@/lib/client/useFormats';
import { useEffect, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Picture } from '@/components/ui/Picture';

export interface Destination {
  key: 'rome' | 'tokyo' | 'paris';
  name: string;
  countryName: string;
  countryCode: string;
  imageUrl: string | null;
  lat: string;
  lng: string;
}

/** Shows one city after another until someone chooses, or at once stays still for those who prefer less motion. */
export function Destinations({ destinations }: { destinations: Destination[] }) {
  const t = useTranslations('landing.destinations');
  const [active, setActive] = useState(0);
  const [turning, setTurning] = useState(true);
  const { key, name, imageUrl, lat, lng } = destinations[active];
  const { countryName } = useFormats();
  const countryOf = (each: Destination) => countryName(each.countryCode, each.countryName);

  useEffect(() => {
    if (!turning || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setActive((current) => (current + 1) % destinations.length), 3500);
    return () => clearInterval(timer);
  }, [turning, destinations.length]);

  const stop = () => setTurning(false);
  return (
    <section
      id="explore"
      className="on-dark relative scroll-mt-16 lg:min-h-screen flex items-center overflow-hidden bg-[var(--deep-forest)]"
      onPointerEnter={stop}
      onFocus={stop}
    >
      <div className="absolute inset-0">
        <Picture key={key} src={imageUrl} alt="" className="w-full h-full opacity-[0.28] animate-fade-in [&_svg]:hidden" />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to right, rgba(16,38,31,0.98) 40%, rgba(16,38,31,0.4))' }}
        />
      </div>

      <div className="relative w-full max-w-7xl mx-auto px-6 lg:px-16 grid lg:grid-cols-2 gap-12 lg:gap-16 items-center py-24">
        <div className="space-y-8">
          <div>
            <p className="eyebrow mb-4">{t('eyebrow')}</p>
            <h2 className="font-display text-6xl sm:text-7xl font-bold leading-none mb-3 tracking-tight text-[var(--warm-ivory)]">
              {name}
            </h2>
            <p className="text-sm font-medium mb-2 text-[var(--terracotta-on-dark)]">{countryOf(destinations[active])}</p>
            {/* Room for two lines, so that the page does not jump with each city. */}
            <p className="text-xl leading-relaxed max-w-md min-h-[4rem] text-[#CFC2A8]">{t(`taglines.${key}`)}</p>
          </div>
          <p className="flex items-center gap-2 text-xs text-[#B9AD97]">
            <MapPin className="w-3.5 h-3.5" aria-hidden />
            {t('coordinates', { lat, lng })}
          </p>
          <div role="group" aria-label={t('choose')} className="flex flex-wrap items-center gap-3">
            {destinations.map((destination, i) => (
              <button
                key={destination.key}
                type="button"
                aria-pressed={i === active}
                onClick={() => {
                  stop();
                  setActive(i);
                }}
                className="chip"
              >
                {destination.name}
              </button>
            ))}
          </div>
        </div>

        <div
          key={key}
          className="rounded-3xl overflow-hidden shadow-2xl animate-fade-up border border-[rgba(216,200,170,0.1)] bg-[var(--deep-forest)]"
        >
          <Picture src={imageUrl} alt={name} className="w-full h-72" />
          <div className="p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-display text-2xl font-bold text-[var(--warm-ivory)]">{name}</p>
              <p className="text-xs mt-0.5 text-[var(--terracotta-on-dark)]">{countryOf(destinations[active])}</p>
            </div>
            <Link href="/trips/new" className={buttonClass('primary')}>
              {t('plan')}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

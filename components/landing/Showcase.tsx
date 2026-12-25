'use client';

import { ArrowRight, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { ArtLayer, sceneOf } from './CityArt';
import type { HeroKey, LandingCity } from './data';
import { prefersLessMotion } from './motion';
import { Photo } from './Photo';

const TURN_MS = 5200;

/**
 * The first screen: one place after another, each drawn in layers, until someone
 * chooses or pauses. It waits while it is out of sight or something is open over it.
 */
export function Showcase({ cities, demo, children }: { cities: (LandingCity & { key: HeroKey })[]; demo: string; children: ReactNode }) {
  const t = useTranslations('landing.hero');
  const [{ active, before }, setShown] = useState({ active: 0, before: 0 });
  const [playing, setPlaying] = useState(true);
  const stage = useRef<HTMLElement>(null);
  const show = (next: number) => setShown(({ active }) => (next === active ? { active, before: active } : { active: next, before: active }));

  useEffect(() => {
    if (!playing || prefersLessMotion()) return;
    let seen = true;
    const observer = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    observer.observe(stage.current!);
    const timer = setInterval(() => {
      if (!seen || document.hidden || document.querySelector('dialog[open], [data-popover]')) return;
      setShown(({ active }) => ({ active: (active + 1) % cities.length, before: active }));
    }, TURN_MS);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, [playing, cities.length]);

  const { key } = cities[active];
  return (
    <section ref={stage} className="hero" data-parallax data-paused={!playing || undefined}>
      <div className="hero-world" aria-hidden>
        {before !== active && <Scene key={`before-${cities[before].key}`} cityKey={cities[before].key} title={<Title cityKey={cities[before].key} />} />}
        <Scene key={key} cityKey={key} title={<Title cityKey={key} />} arriving={before !== active} />
        {before !== active && <div key={`mist-${key}`} className="hero-mist" />}
        <div className="hero-clouds">
          <Cloud className="hero-cloud-1" />
          <Cloud className="hero-cloud-2" />
          <Cloud className="hero-cloud-3" />
        </div>
        <div className="hero-floor" />
      </div>

      <div className="hero-content">
        <h1 className="hero-heading font-display">{t.rich('title', { em: (text) => <em>{text}</em> })}</h1>
        <div className="hero-middle">
          <div className="hero-caption">
            <p key={key} className="animate-fade-up">{t(`taglines.${key}`)}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className={buttonClass('primary')}>
                {t('start')}
                <ArrowRight className="w-4 h-4" aria-hidden />
              </Link>
              <Link href={demo} prefetch={false} className={buttonClass('outline')}>
                {t('demo')}
              </Link>
            </div>
          </div>
          <div role="group" aria-label={t('choose')} className="hero-rings">
            {cities.map((city, i) => (
              <button
                key={city.key}
                type="button"
                aria-pressed={i === active}
                className="hero-thumb"
                onClick={() => {
                  setPlaying(false);
                  show(i);
                }}
              >
                <Photo cityKey={city.key} src={city.imageUrl} eager />
                <span className="hero-thumb-name">{city.name}</span>
              </button>
            ))}
            <button type="button" className="hero-pause" aria-label={playing ? t('pause') : t('play')} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause className="w-4 h-4" aria-hidden /> : <Play className="w-4 h-4" aria-hidden />}
            </button>
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

function Title({ cityKey }: { cityKey: HeroKey }) {
  const t = useTranslations('landing.hero.titles');
  return t.rich(cityKey, { city: (name) => <span className="hero-city font-display">{name}</span> });
}

/** Far to near: sky, sun, hills, the title, the landmark in front of it, and trees in front of all. */
function Scene({ cityKey, title, arriving = false }: { cityKey: string; title: ReactNode; arriving?: boolean }) {
  const scene = sceneOf(cityKey);
  return (
    <div className={`hero-scene art-${scene} ${arriving ? 'arriving' : ''}`}>
      <div className="hero-sun" />
      <ArtLayer scene={scene} layer="far" className="hero-far" />
      <p className="hero-title">{title}</p>
      <ArtLayer scene={scene} layer="middle" className="hero-mid" />
      <ArtLayer scene={scene} layer="near" className="hero-near" />
    </div>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 300 100" className={`hero-cloud ${className}`} fill="white">
      <path d="M20 88C0 88 0 62 28 60C30 40 62 32 78 46C88 14 140 4 164 34C186 16 232 24 232 54C262 48 296 66 280 88Z" />
    </svg>
  );
}

'use client';

import { ArrowRight, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { HeroKey, LandingCity } from './data';
import { prefersLessMotion } from './motion';
import { CloudBank } from './Painting';
import { Photo } from './Photo';
import { ownPhoto } from './photos';

const TURN_MS = 5200;

/**
 * The first screen: one place after another until someone chooses or pauses. The
 * next one wipes in from the right behind a band of mist, title and all. It waits
 * while it is out of sight or something is open over it.
 */
export function Showcase({ cities, demo, children }: { cities: (LandingCity & { key: HeroKey })[]; demo: string; children: ReactNode }) {
  const t = useTranslations('landing.hero');
  const [{ active, before, turns }, setShown] = useState({ active: 0, before: -1, turns: 0 });
  const [playing, setPlaying] = useState(true);
  const stage = useRef<HTMLElement>(null);
  const show = (next: number) =>
    setShown((shown) => (next === shown.active ? shown : { active: next, before: shown.active, turns: shown.turns + 1 }));

  useEffect(() => {
    if (!playing || prefersLessMotion()) return;
    let seen = true;
    const observer = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    observer.observe(stage.current!);
    const timer = setInterval(() => {
      if (!seen || document.hidden || document.querySelector('dialog[open], [data-popover]')) return;
      setShown(({ active, turns }) => ({ active: (active + 1) % cities.length, before: active, turns: turns + 1 }));
    }, TURN_MS);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, [playing, cities.length]);

  // Counted from the foot of the column, where the first city stands.
  const row = (i: number) => cities.length - 1 - i;
  const place = (i: number) => ({ '--row': row(i), '--below': row(active) < row(i) ? 1 : 0 }) as CSSProperties;
  const { key } = cities[active];

  return (
    <section
      ref={stage}
      className="hero"
      data-parallax
      data-turned={turns > 0 || undefined}
      data-turn={turns % 2}
      data-paused={!playing || undefined}
      style={{ '--active-row': row(active), '--rows': cities.length } as CSSProperties}
    >
      <div className="hero-world" aria-hidden>
        <div className="hero-slides">
          {cities.map((city, i) => (
            <Scene key={city.key} city={city} state={i === active ? 'on' : i === before ? 'off' : 'away'} />
          ))}
          {turns > 0 && <div key={turns} className="hero-mist" />}
        </div>
        <div className="hero-sky-clouds">
          <CloudBank seed={21} className="hero-cloud-top" />
        </div>
        <div className="hero-bank">
          <CloudBank seed={8} className="hero-cloud-back" />
          <CloudBank seed={3} className="hero-cloud-front" />
        </div>
        <div className="hero-fade" />
      </div>

      <div className="hero-rail">
        <div className="hero-ring hero-ring-inner" aria-hidden />
        <div className="hero-ring hero-ring-outer" aria-hidden />
        <div className="hero-connector" aria-hidden />
        <div className="hero-caption">
          <span className="hero-bar" aria-hidden />
          <h1 className="hero-heading">{t.rich('title', { em: (text) => <em>{text}</em> })}</h1>
          <div className="hero-words">
            <p>{t(`taglines.${key}`)}</p>
          </div>
          <div className="hero-actions" data-fades>
            <Link href="/signup" className="hero-action">
              {t('start')}
              <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
            <Link href={demo} prefetch={false} className="hero-action hero-action-clear">
              {t('demo')}
            </Link>
          </div>
        </div>
        <div role="group" aria-label={t('choose')} data-fades>
          {cities.map((city, i) => (
            <button
              key={city.key}
              type="button"
              aria-pressed={i === active}
              className="hero-thumb"
              style={place(i)}
              title={city.name}
              onClick={() => {
                setPlaying(false);
                show(i);
              }}
            >
              <Photo cityKey={city.key} src={ownPhoto('hero', city.key) ?? city.imageUrl} eager />
              <span className="sr-only">{city.name}</span>
            </button>
          ))}
        </div>
        <button type="button" data-fades className="hero-pause" aria-label={playing ? t('pause') : t('play')} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause className="w-4 h-4" aria-hidden /> : <Play className="w-4 h-4" aria-hidden />}
        </button>
      </div>
      {children}
    </section>
  );
}

/** A photo or painting of the place with its giant title, which wipe together. */
function Scene({ city, state }: { city: LandingCity & { key: HeroKey }; state: 'on' | 'off' | 'away' }) {
  const photo = ownPhoto('hero', city.key);
  return (
    <div className="hero-scene" data-state={state}>
      <div className="hero-photo">
        <Photo cityKey={city.key} src={null} framing="wide" />
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at
          <img src={photo} alt="" className="hero-own" />
        )}
      </div>
      <div className="hero-tint" />
      <Title cityKey={city.key} />
    </div>
  );
}

/** Each word rises from behind its own line. A title of one city stands on two. */
function Title({ cityKey }: { cityKey: HeroKey }) {
  const t = useTranslations('landing.hero.titles');
  const marked = t.markup(cityKey, { city: (name) => `\n${name}` });
  const lines = (cityKey === 'paris' ? marked : marked.replace('\n', '')).split('\n').map((line) => line.trim().split(/\s+/));
  const longest = Math.max(...lines.map((words) => words.join(' ').length));
  return (
    <p className="hero-title" data-lines={lines.length} style={{ '--chars': longest } as CSSProperties}>
      {lines.map((words, line) => (
        <span key={line} className="hero-line">
          {words.map((word, i) => (
            <span key={i} className="hero-word">
              <span style={{ '--i': lines.slice(0, line).flat().length + i } as CSSProperties}>{word}</span>
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}

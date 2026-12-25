'use client';

import { Pause, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { PLACES } from './globePlaces';
import { landDots } from './land';
import { prefersLessMotion } from './motion';

type Globe = ComponentType<{ onReady(): void; paused: boolean }>;

/** A drawn globe at first. The turning one follows once it is near and the browser is idle, on devices that suit it. */
export function GlobeStage() {
  const [Globe, setGlobe] = useState<Globe | null>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const t = useTranslations('landing.globe');

  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersLessMotion()) return;
    let wanted = true;
    let cancel = () => {};
    const load = async () => {
      if (!wanted || !canTurn()) return;
      try {
        const { ImmersiveGlobe } = await import('@/components/ImmersiveGlobe');
        if (wanted) setGlobe(() => ImmersiveGlobe);
      } catch {
        // Not downloaded. The drawn globe is enough.
      }
    };
    // A screen ahead of it, so that it is there when it scrolls into view.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        cancel = whenIdle(load);
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(box.current!);
    return () => {
      wanted = false;
      observer.disconnect();
      cancel();
    };
  }, []);

  return (
    <>
      <div ref={box} aria-hidden className="absolute inset-0">
        {!ready && <DrawnGlobe />}
        {Globe && (
          <StopErrors>
            <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}>
              <Globe paused={paused} onReady={() => setReady(true)} />
            </div>
          </StopErrors>
        )}
      </div>
      {/* The drawn globe stands still, so there is nothing to pause. */}
      {ready && (
        <button type="button" className="hero-pause globe-pause" aria-label={paused ? t('play') : t('pause')} onClick={() => setPaused(!paused)}>
          {paused ? <Play className="w-4 h-4" aria-hidden /> : <Pause className="w-4 h-4" aria-hidden />}
        </button>
      )}
    </>
  );
}

/** After everything on the page has loaded and the browser has nothing better to do. */
function whenIdle(work: () => void): () => void {
  // Safari has no `requestIdleCallback`.
  const { requestIdleCallback = (run: () => void) => window.setTimeout(run, 300) } = window;
  const start = () => requestIdleCallback(work);
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  return () => window.removeEventListener('load', start);
}

function canTurn(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    // Browsers allow only a few at a time.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

/** A graphics fault must not take the page with it. */
class StopErrors extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** As the globe looks from above Arabia: the same land and places, flat. */
function project({ lat, lng }: { lat: number; lng: number }): [number, number] | null {
  const [phi, lambda, centre] = [lat, lng - 45, 18].map((degrees) => (degrees * Math.PI) / 180);
  // The far side is out of sight.
  if (Math.sin(centre) * Math.sin(phi) + Math.cos(centre) * Math.cos(phi) * Math.cos(lambda) < 0) return null;
  const x = Math.cos(phi) * Math.sin(lambda);
  const y = Math.cos(centre) * Math.sin(phi) - Math.sin(centre) * Math.cos(phi) * Math.cos(lambda);
  return [Math.round((100 + 80 * x) * 10) / 10, Math.round((100 - 80 * y) * 10) / 10];
}
/** Each dot is a line of no length with round ends, so that all of them are one path. */
const LAND = landDots(4.5).map(project).filter(Boolean).map((at) => `M${at!.join(' ')}h0`).join('');
const STOPS = ['Paris', 'Rome', 'Cape Town', 'Tokyo'].map((name) => project(PLACES.find((place) => place.name === name)!)!);
const [PARIS, ROME, CAPE_TOWN, TOKYO] = STOPS;
const hop = ([x1, y1]: [number, number], [x2, y2]: [number, number]) =>
  `M${x1} ${y1}Q${(x1 + x2) / 2 + (y2 - y1) * 0.2} ${(y1 + y2) / 2 - Math.abs(x2 - x1) * 0.45} ${x2} ${y2}`;

function DrawnGlobe() {
  return (
    <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full" fill="none">
      <defs>
        <radialGradient id="globe-sea" cx="0.65" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#8A4A62" />
          <stop offset="1" stopColor="#24162A" />
        </radialGradient>
        <radialGradient id="globe-air">
          <stop offset="0.8" stopColor="#FF9E5C" />
          <stop offset="1" stopColor="#FF9E5C" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="96" fill="url(#globe-air)" />
      <circle cx="100" cy="100" r="80" fill="url(#globe-sea)" />
      <path d={LAND} stroke="#F3C9B4" strokeWidth="1.7" strokeLinecap="round" />
      <path d={hop(PARIS, ROME) + hop(ROME, CAPE_TOWN) + hop(ROME, TOKYO)} stroke="#F39419" strokeWidth="1" strokeLinecap="round" />
      {STOPS.map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="2.2" fill="#F39419" />
      ))}
    </svg>
  );
}

'use client';

import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { PLACES } from './globePlaces';
import { prefersLessMotion } from './motion';

type Globe = ComponentType<{ onReady(): void }>;

/** A drawn globe at first. The turning one follows once it is near and the browser is idle, on devices that suit it. */
export function GlobeStage() {
  const [Globe, setGlobe] = useState<Globe | null>(null);
  const [ready, setReady] = useState(false);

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
    <div ref={box} aria-hidden className="absolute inset-0">
      {!ready && <DrawnGlobe />}
      {Globe && (
        <StopErrors>
          <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}>
            <Globe onReady={() => setReady(true)} />
          </div>
        </StopErrors>
      )}
    </div>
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

function DrawnGlobe() {
  return (
    <svg
      viewBox="0 0 200 200"
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[86%] max-w-[92%] opacity-60"
      fill="none"
    >
      <circle cx="100" cy="100" r="90" fill="#3D2E39" stroke="#7A6072" />
      <ellipse cx="100" cy="100" rx="90" ry="35" stroke="#7A6072" />
      <ellipse cx="100" cy="100" rx="50" ry="90" stroke="#7A6072" />
      {PLACES.map(({ name, lat, lng }) => (
        <circle key={name} cx={100 + (lng / 180) * 70} cy={100 - (lat / 90) * 60} r="1.5" fill="#F39419" />
      ))}
    </svg>
  );
}

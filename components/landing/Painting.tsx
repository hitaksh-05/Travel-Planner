'use client';

import { useEffect, useRef } from 'react';
import type { Framing } from './paint/names';
import { inTurn } from './paint/turns';

/** Browsers without a canvas, such as the one tests run in, keep the plain sky behind. */
const canPaint = () => typeof window !== 'undefined' && 'CanvasRenderingContext2D' in window;

/**
 * A city painted onto a canvas the size of its box. The painter is loaded apart from
 * the page, and each canvas is painted when it comes near the screen.
 */
export function Painting({ cityKey, framing = 'tile', className = '' }: { cityKey: string; framing?: Framing; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canPaint()) return;
    const element = canvas.current!;
    let near = false;
    let gone = false;
    let timer = 0;
    let painted = '';
    const paint = () => {
      clearTimeout(timer);
      // A change of size waits until it has settled.
      timer = window.setTimeout(async () => {
        // Without a connection the painter may not be there; the plain sky stays.
        const painter = await import('./paint/scenes').catch(() => null);
        if (!painter) return;
        await inTurn(() => {
          const { offsetWidth: width, offsetHeight: height } = element;
          const size = `${width}x${height}`;
          if (gone || !width || !height || size === painted) return;
          painted = size;
          painter.paintScene(element, cityKey, width, height, framing);
        });
      }, painted ? 250 : 0);
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near) paint();
      },
      { rootMargin: '300px' },
    );
    seen.observe(element);
    const sized = new ResizeObserver(() => near && paint());
    sized.observe(element);
    return () => {
      gone = true;
      clearTimeout(timer);
      seen.disconnect();
      sized.disconnect();
    };
  }, [cityKey, framing]);

  return <canvas ref={canvas} aria-hidden className={`painting ${className}`} />;
}

/** Clouds of the site's own making, lit from above. */
export function CloudBank({ seed, className }: { seed: number; className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canPaint()) return;
    // Held here: React empties the ref of a canvas it takes away before this is cleaned up.
    const element = canvas.current!;
    let gone = false;
    const timer = setTimeout(async () => {
      const painter = await import('./paint/clouds').catch(() => null);
      await inTurn(() => {
        if (!gone) painter?.paintCloudBank(element, seed);
      });
    }, 30);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [seed]);
  return <canvas ref={canvas} aria-hidden className={className} />;
}

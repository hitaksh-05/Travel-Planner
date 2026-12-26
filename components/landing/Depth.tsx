'use client';

import { useEffect } from 'react';
import { prefersLessMotion } from './motion';

/**
 * Makes the page answer to the pointer and to scrolling. The first screen is told
 * how far it has been scrolled (`--scroll` in pixels, `--sv` in window heights) and
 * where the pointer is (`--px`, `--py`), and cards with `[data-tilt]` lean towards
 * the pointer. CSS does the drawing.
 */
export function Depth() {
  useEffect(() => {
    if (prefersLessMotion()) return;
    let frame = 0;
    let pointer: PointerEvent | null = null;
    let tilted: HTMLElement | null = null;

    const settle = () => {
      tilted?.style.removeProperty('--rx');
      tilted?.style.removeProperty('--ry');
      tilted = null;
    };
    const draw = () => {
      frame = 0;
      const stage = document.querySelector<HTMLElement>('[data-parallax]');
      if (stage) {
        const scrolled = Math.min(window.scrollY, stage.offsetHeight);
        stage.style.setProperty('--scroll', String(scrolled));
        const height = scrolled / window.innerHeight;
        stage.style.setProperty('--sv', height.toFixed(4));
        // The column of places fades out by half a window (landing.css); what cannot be seen is not to be used.
        stage.querySelectorAll('[data-fades]').forEach((part) => part.toggleAttribute('inert', height >= 0.45));
      }
      if (!pointer) return;
      stage?.style.setProperty('--px', (pointer.clientX / window.innerWidth - 0.5).toFixed(3));
      stage?.style.setProperty('--py', (pointer.clientY / window.innerHeight - 0.5).toFixed(3));
      const card = (pointer.target as Element).closest<HTMLElement>('[data-tilt]');
      if (card !== tilted) settle();
      tilted = card;
      if (card) {
        const box = card.getBoundingClientRect();
        card.style.setProperty('--ry', `${(((pointer.clientX - box.left) / box.width - 0.5) * 10).toFixed(2)}deg`);
        card.style.setProperty('--rx', `${((0.5 - (pointer.clientY - box.top) / box.height) * 10).toFixed(2)}deg`);
      }
      pointer = null;
    };
    const ask = () => (frame ||= requestAnimationFrame(draw));
    const onPointer = (event: PointerEvent) => {
      // A finger is scrolling, not pointing.
      if (event.pointerType === 'touch') return;
      pointer = event;
      ask();
    };
    ask();
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', ask, { passive: true });
    document.documentElement.addEventListener('pointerleave', settle);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', ask);
      document.documentElement.removeEventListener('pointerleave', settle);
      settle();
    };
  }, []);
  return null;
}

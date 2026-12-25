'use client';

import { useEffect } from 'react';

const PRESSABLE = 'a, button, label, summary, [role="button"], .search-field, .city-card';
/** Where the pointer of the system says more than a dot can. */
const TYPING = 'input, select, textarea';

/**
 * A grey dot that follows a mouse on this page. It grows over what can be pressed
 * and becomes a ring while pressed. Add `?rec` for a larger one, to record with.
 */
export function Cursor() {
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: fine)').matches) return;
    const dot = document.createElement('div');
    dot.className = 'cursor-dot';
    dot.setAttribute('aria-hidden', 'true');
    if (new URLSearchParams(window.location.search).has('rec')) dot.dataset.rec = 'true';
    const root = document.documentElement;
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const target = event.target as Element;
      // An open window lies above the page, so the dot has to be inside it.
      const home = target.closest?.('dialog') ?? document.body;
      if (dot.parentElement !== home) home.append(dot);
      root.classList.add('has-cursor');
      dot.style.translate = `${event.clientX}px ${event.clientY}px`;
      dot.hidden = Boolean(target.closest?.(TYPING));
      dot.toggleAttribute('data-over', Boolean(target.closest?.(PRESSABLE)));
    };
    const down = () => dot.setAttribute('data-down', '');
    const up = () => dot.removeAttribute('data-down');
    const leave = () => (dot.hidden = true);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    root.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      root.removeEventListener('pointerleave', leave);
      root.classList.remove('has-cursor');
      dot.remove();
    };
  }, []);
  return null;
}

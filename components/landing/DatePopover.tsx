'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDays, type DateStr } from '@/lib/domain/dates';
import type { DateRange } from '@/lib/domain/tripLinks';

export interface CalendarProps {
  today: DateStr;
  range: DateRange;
  onPick(day: DateStr): void;
  onClose(): void;
  /** Something else was turned to, which keeps the focus. */
  onLeave(): void;
}

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const monthOf = (day: DateStr) => day.slice(0, 7);
/** The first of the month that is `by` months away. */
function shift(day: DateStr, by: number): DateStr {
  const date = new Date(`${monthOf(day)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 10);
}

/** One month to choose from, with the arrow keys or by pressing. Days gone by cannot be chosen. */
export function DatePopover({ today, range, onPick, onClose, onLeave }: CalendarProps) {
  const t = useTranslations('landing.search');
  const ui = useTranslations('ui');
  const language = useLocale();
  const locale = language === 'en' ? 'en-GB' : language;
  const [focused, setFocused] = useState<DateStr>(range.start || today);
  const box = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(true);
  // It drops down from the bar, or rises where the window has no room below.
  useLayoutEffect(() => {
    const element = box.current!;
    const room = window.innerHeight - element.parentElement!.getBoundingClientRect().bottom;
    element.toggleAttribute('data-up', room < element.offsetHeight + 16);
  }, []);
  const format = (options: Intl.DateTimeFormatOptions, day: DateStr) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(day));

  useEffect(() => {
    if (moveFocus.current) box.current?.querySelector<HTMLElement>(`[data-day="${focused}"]`)?.focus();
    moveFocus.current = false;
  }, [focused]);

  useEffect(() => {
    const outside = (event: Event) => {
      const target = event.target as Element;
      // The fields of the search open and close it themselves.
      if (!box.current?.contains(target) && !target.closest('.search-field[aria-haspopup="dialog"]')) onLeave();
    };
    // A key on a button makes a click without a press. Heard before the page changes what was clicked.
    document.addEventListener('pointerdown', outside);
    document.addEventListener('click', outside, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('click', outside, true);
    };
  }, [onLeave]);

  const first = shift(focused, 0);
  const length = Number(addDays(shift(focused, 1), -1).slice(8));
  // Weeks start on Monday.
  const blanks = (new Date(first).getUTCDay() + 6) % 7;
  const days = Array.from({ length }, (_, i) => addDays(first, i));
  const step = (to: DateStr, focus: boolean) => {
    moveFocus.current = focus;
    setFocused(to < today ? today : to);
  };

  return (
    <div
      ref={box}
      data-popover
      role="dialog"
      aria-label={t('calendar')}
      className="date-popover"
      onKeyDown={(event) => {
        if (event.key === 'Escape') return onClose();
        const by = STEPS[event.key];
        if (!by || !(event.target as HTMLElement).dataset.day) return;
        event.preventDefault();
        step(addDays(focused, by), true);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="date-nav" aria-label={t('previous')} disabled={monthOf(focused) <= monthOf(today)} onClick={() => step(shift(focused, -1), false)}>
          <ChevronLeft className="w-5 h-5" aria-hidden />
        </button>
        <p aria-live="polite" className="font-display text-lg">{format({ month: 'long', year: 'numeric' }, first)}</p>
        <button type="button" className="date-nav" aria-label={t('next')} onClick={() => step(shift(focused, 1), false)}>
          <ChevronRight className="w-5 h-5" aria-hidden />
        </button>
      </div>
      <p className="text-sm text-[var(--muted)] text-center">{range.start && !range.end ? t('pickEnd') : t('pickStart')}</p>
      <div className="date-grid">
        {/* 2024-01-01 was a Monday. */}
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} aria-hidden className="date-weekday">{format({ weekday: 'narrow' }, addDays('2024-01-01', i))}</span>
        ))}
        {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            data-day={day}
            className="date-day"
            disabled={day < today}
            tabIndex={day === focused ? 0 : -1}
            aria-label={format({ dateStyle: 'full' }, day)}
            aria-pressed={day === range.start || day === range.end}
            data-between={(range.end && day > range.start && day < range.end) || undefined}
            onClick={() => {
              moveFocus.current = false;
              setFocused(day);
              onPick(day);
            }}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
      <button type="button" className="date-nav mx-auto" aria-label={ui('close')} onClick={onClose}>
        <X className="w-5 h-5" aria-hidden />
      </button>
    </div>
  );
}

'use client';

import { CalendarCheck, CalendarDays, MapPin, Send, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useToday } from '@/lib/client/useToday';
import { isBudget, pickDate, tripLink, type DateRange } from '@/lib/domain/tripLinks';
import { chosen } from './chosen';
import type { CalendarProps } from './DatePopover';

/** Where, when and for how much. It opens the form for a new trip, filled in with that. */
export function SearchBar({ destinations }: { destinations: { key: string; name: string }[] }) {
  const t = useTranslations('landing.search');
  const locale = useLocale();
  const router = useRouter();
  const today = useToday();
  const [city, setCity] = useState('');
  const [budget, setBudget] = useState('');
  const [dates, setDates] = useState<DateRange>({ start: '', end: '' });
  const [Popover, setPopover] = useState<ComponentType<CalendarProps> | null>(null);
  const [open, setOpen] = useState(false);
  const [isBudgetWrong, setBudgetWrong] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const budgetInput = useRef<HTMLInputElement>(null);

  // Another page, and back: the bar starts empty, and so does what it told the city window.
  useEffect(
    () => () => {
      chosen.dates = { start: '', end: '' };
    },
    [],
  );

  const shown = (day: string) =>
    day
      ? new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day))
      : t('add');
  const close = () => {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  };
  const openCalendar = async (button: HTMLButtonElement) => {
    opener.current = button;
    // Loaded only for those who want it.
    const { DatePopover } = await import('./DatePopover');
    setPopover(() => DatePopover);
    setOpen(true);
  };

  return (
    <div className="search-place">
      <form
        className="search-bar"
        aria-label={t('label')}
        action="/trips/new"
        onSubmit={(event) => {
          event.preventDefault();
          if (budget.trim() !== '' && !isBudget(budget)) return setBudgetWrong(true);
          router.push(tripLink({ city, ...dates, budget }));
        }}
      >
        <label className="search-field search-where">
          <MapPin className="search-icon" aria-hidden />
          <span className="search-label">{t('where')}</span>
          <select name="city" className="search-value" value={city} onChange={(event) => setCity(event.target.value)}>
            <option value="">{t('anywhere')}</option>
            {destinations.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        {(['start', 'end'] as const).map((which) => {
          const Icon = which === 'start' ? CalendarDays : CalendarCheck;
          return (
            <button
              key={which}
              type="button"
              className="search-field"
              data-raised={which === 'start' || undefined}
              aria-haspopup="dialog"
              aria-expanded={open}
              disabled={!today}
              onClick={(event) => (open ? close() : void openCalendar(event.currentTarget))}
            >
              <Icon className="search-icon" aria-hidden />
              <span className="search-label">{t(which)}</span>
              <span className="search-value">{shown(dates[which])}</span>
            </button>
          );
        })}
        <label className="search-field">
          <Wallet className="search-icon" aria-hidden />
          <span className="search-label">{t('budget')}</span>
          <input
            ref={budgetInput}
            name="budget"
            className="search-value"
            inputMode="decimal"
            autoComplete="off"
            placeholder={t('budgetHint')}
            value={budget}
            aria-invalid={isBudgetWrong || undefined}
            aria-describedby={isBudgetWrong ? 'search-budget-wrong' : undefined}
            onChange={(event) => {
              setBudget(event.target.value);
              setBudgetWrong(false);
            }}
          />
        </label>
        <button type="submit" className="search-submit" title={t('submit')}>
          <Send className="w-5 h-5" aria-hidden />
          <span>{t('submit')}</span>
        </button>
        {isBudgetWrong && (
          <p id="search-budget-wrong" role="alert" className="field-error search-wrong">
            {t('budgetWrong')}
          </p>
        )}
        {open && Popover && today && (
          <Popover
            today={today}
            range={dates}
            onPick={(day) => {
              const next = pickDate(dates, day);
              setDates(next);
              chosen.dates = next;
              // Both days are chosen, so on to the next question.
              if (next.end) {
                setOpen(false);
                budgetInput.current?.focus({ preventScroll: true });
              }
            }}
            onClose={close}
            onLeave={() => setOpen(false)}
          />
        )}
      </form>
    </div>
  );
}

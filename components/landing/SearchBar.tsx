'use client';

import { CalendarDays, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type ComponentType } from 'react';
import { Button } from '@/components/ui/Button';
import { useToday } from '@/lib/client/useToday';
import { isBudget, pickDate, tripLink, type DateRange } from '@/lib/domain/tripLinks';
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

  const shown = (day: string) =>
    day
      ? new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(day))
      : t('add');
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };
  const openCalendar = async (button: HTMLButtonElement) => {
    opener.current = button;
    // Loaded only for those who want it.
    const { DatePopover } = await import('./DatePopover');
    setPopover(() => DatePopover);
    setOpen(true);
  };

  return (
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
      <label className="search-field">
        <span>{t('where')}</span>
        <select name="city" value={city} onChange={(event) => setCity(event.target.value)}>
          <option value="">{t('anywhere')}</option>
          {destinations.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      {(['start', 'end'] as const).map((which) => (
        <button
          key={which}
          type="button"
          className="search-field"
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={!today}
          onClick={(event) => (open ? close() : void openCalendar(event.currentTarget))}
        >
          <span>{t(which)}</span>
          <span className="search-value">
            {shown(dates[which])}
            <CalendarDays className="w-4 h-4 shrink-0" aria-hidden />
          </span>
        </button>
      ))}
      <label className="search-field">
        <span>{t('budget')}</span>
        <input
          name="budget"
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
      <Button type="submit" className="search-submit">
        <Search className="w-4 h-4" aria-hidden />
        {t('submit')}
      </Button>
      {isBudgetWrong && (
        <p id="search-budget-wrong" role="alert" className="field-error col-span-full px-3 pb-1">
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
            if (next.end) close();
          }}
          onClose={close}
        />
      )}
    </form>
  );
}

'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { Button } from '@/components/ui/Button';
import { WhenLoaded } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { useCities } from '@/lib/client/queries';
import type { AdminItineraryDay, City } from '@/lib/domain/types';
import { AreaField } from './EditFrame';

/**
 * The inputs keep what is typed in them. This is only which days there are and
 * in what order; `id` ties a day to its inputs, wherever it moves.
 */
interface DayEntry {
  id: number;
  start: AdminItineraryDay;
}
export interface Days {
  list: DayEntry[];
  add(cityKey: string): void;
  remove(index: number): void;
  /** Swaps it with the one before (-1) or after (1). */
  move(index: number, by: -1 | 1): void;
}

const emptyDay = (cityKey: string): AdminItineraryDay => ({
  cityKey, title: '', description: '', activities: [], costInr: 0, foodInr: 0, transportInr: 0, note: '',
});

export function useDays(start: AdminItineraryDay[] | undefined, onChange: () => void): Days {
  const [list, setList] = useState<DayEntry[]>(() => (start ?? [emptyDay('')]).map((day, id) => ({ id, start: day })));
  const change = (next: DayEntry[]) => {
    onChange();
    setList(next);
  };
  return {
    list,
    add: (cityKey) => change([...list, { id: Math.max(...list.map(({ id }) => id)) + 1, start: emptyDay(cityKey) }]),
    remove: (index) => change(list.filter((_, i) => i !== index)),
    move: (index, by) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      change(next);
    },
  };
}

export function DaysFields({ days, fields }: { days: Days; fields: Record<string, string> }) {
  const t = useTranslations('admin.itineraries.days');
  const [q, setQ] = useState('');
  const cities = useCities({ q });
  // Every city seen so far stays a choice, so that a search takes none away that a day has.
  const [seen, setSeen] = useState<{ from?: City[]; choices: City[] }>({ choices: [] });
  if (cities.data && cities.data !== seen.from) {
    const known = new Set(seen.choices.map(({ key }) => key));
    setSeen({ from: cities.data, choices: [...cities.data.filter(({ key }) => !known.has(key)), ...seen.choices] });
  }
  const section = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // Moving a day in the page takes the focus from its button, so it is given back.
  const pressed = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!pressed.current) return;
    (pressed.current.isConnected ? pressed.current : addButton.current)?.focus();
    pressed.current = null;
  }, [days.list]);

  const add = () => {
    const last = section.current?.querySelector<HTMLSelectElement>(`[name="days.${days.list.length - 1}.cityKey"]`);
    days.add(last?.value ?? '');
  };
  return (
    <section ref={section} aria-labelledby="days-title" className="space-y-5">
      <h3 id="days-title" className="font-display text-xl font-bold text-[var(--deep-forest)]">
        {t('title')}
      </h3>
      <TextField
        label={t('findCity')}
        hint={t('findCityHint')}
        type="search"
        value={q}
        maxLength={100}
        onChange={(event) => setQ(event.target.value)}
        // Enter would save the trip.
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      <WhenLoaded of={seen.from ? { ...cities, data: seen.choices } : cities}>
        {(choices) => (
          <div className="space-y-5">
            {days.list.map(({ id, start }, index) => (
              <Day
                key={id}
                index={index}
                count={days.list.length}
                start={start}
                cities={choices}
                fields={fields}
                onMove={(by, button) => {
                  pressed.current = button;
                  days.move(index, by);
                }}
                onRemove={(button) => {
                  pressed.current = button;
                  days.remove(index);
                }}
              />
            ))}
          </div>
        )}
      </WhenLoaded>
      <Button ref={addButton} variant="outline" onClick={add}>
        <Plus className="w-4 h-4" aria-hidden /> {t('add')}
      </Button>
    </section>
  );
}

interface DayProps {
  /** Its place, which is also in the names the server uses for it. */
  index: number;
  count: number;
  start: AdminItineraryDay;
  cities: City[];
  fields: Record<string, string>;
  onMove(by: -1 | 1, button: HTMLElement): void;
  onRemove(button: HTMLElement): void;
}

function Day({ index, count, start, cities, fields, onMove, onRemove }: DayProps) {
  const whereIs = useWhereIs();
  const t = useTranslations('admin.itineraries.days');
  const number = index + 1;
  const field = (name: keyof AdminItineraryDay) => ({ name: `days.${index}.${name}`, error: fields[`days.${index}.${name}`] });
  /** A city that no search has found yet is known only by its key. */
  const labelOf = (cityKey: string) => {
    const city = cities.find(({ key }) => key === cityKey);
    return city ? `${city.name}, ${whereIs(city)}` : cityKey;
  };
  const rupees = { type: 'number', min: 0, step: 1, required: true } as const;
  return (
    <fieldset className="min-w-0 rounded-2xl p-4 sm:p-5 space-y-5 bg-[var(--ivory-dim)]">
      <legend className="float-left font-semibold text-[var(--deep-forest)]">{t('number', { number })}</legend>
      <div className="flex justify-end gap-3">
        {index > 0 && (
          <button type="button" className="icon-button" aria-label={t('up', { number })} onClick={(event) => onMove(-1, event.currentTarget)}>
            <ArrowUp className="w-4 h-4" aria-hidden />
          </button>
        )}
        {number < count && (
          <button type="button" className="icon-button" aria-label={t('down', { number })} onClick={(event) => onMove(1, event.currentTarget)}>
            <ArrowDown className="w-4 h-4" aria-hidden />
          </button>
        )}
        {count > 1 && (
          <button type="button" className="icon-button" aria-label={t('remove', { number })} onClick={(event) => onRemove(event.currentTarget)}>
            <Trash2 className="w-4 h-4" aria-hidden />
          </button>
        )}
      </div>
      <div className="grid sm:grid-cols-2 gap-5">
        <SelectField
          label={t('city')}
          {...field('cityKey')}
          required
          defaultValue={start.cityKey}
          options={[
            { value: '', label: t('choose') },
            // Always in the same place: a choice that moves is not chosen any more.
            ...(start.cityKey ? [{ value: start.cityKey, label: labelOf(start.cityKey) }] : []),
            ...cities.filter(({ key }) => key !== start.cityKey).map(({ key }) => ({ value: key, label: labelOf(key) })),
          ]}
        />
        <TextField label={t('dayTitle')} {...field('title')} required dir="auto" defaultValue={start.title} />
      </div>
      <AreaField label={t('description')} {...field('description')} rows={2} defaultValue={start.description} />
      <AreaField label={t('activities')} hint={t('activitiesHint')} {...field('activities')} defaultValue={start.activities.join('\n')} />
      <div className="grid sm:grid-cols-3 gap-5">
        <TextField label={t('costInr')} {...field('costInr')} {...rupees} defaultValue={start.costInr} />
        <TextField label={t('foodInr')} {...field('foodInr')} {...rupees} defaultValue={start.foodInr} />
        <TextField label={t('transportInr')} {...field('transportInr')} {...rupees} defaultValue={start.transportInr} />
      </div>
      <AreaField label={t('note')} {...field('note')} rows={2} defaultValue={start.note} />
    </fieldset>
  );
}

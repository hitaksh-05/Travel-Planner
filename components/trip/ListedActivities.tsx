import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PhotoCredit } from '@/components/catalogue/PhotoCredit';
import { PlacesCredit } from '@/components/catalogue/PlacesNote';
import { usePriceText } from '@/components/catalogue/usePriceText';
import { filterOptions } from '@/components/catalogue/options';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { CARD } from '@/components/ui/Page';
import { Panel } from '@/components/ui/Panel';
import { Picture } from '@/components/ui/Picture';
import { useStatus } from '@/components/ui/Status';
import { useFormats } from '@/lib/client/useFormats';
import { addActivity } from '@/lib/client/tripEdits';
import { ACTIVITY_CATEGORIES, type Activity } from '@/lib/domain/types';
import type { PickerProps } from './Activities';
import { useDayName } from './days';

/** A city can have more than a hundred. */
const SHOWN = 24;

/** The activities that the catalogue has for a city. */
export function ListedActivities({ trip, edit, stop, day, activities }: PickerProps & { activities: Activity[] }) {
  const { formatDuration } = useFormats();
  const t = useTranslations('trip.pick');
  const common = useTranslations('common');
  const activity = useTranslations('trip.activity');
  const card = useTranslations('cityCard');
  const priceText = usePriceText();
  const dayName = useDayName(trip);
  const showStatus = useStatus();
  const [filters, setFilters] = useState({ q: '', category: '', maxCost: '' });
  const [all, setAll] = useState(false);
  const found = activities.filter((each) => matches(each, filters));
  const shown = all ? found : found.slice(0, SHOWN);

  const add = async ({ key, name }: Activity) => {
    // Else a double press would add it twice.
    if (edit.adding) return;
    const outcome = await edit.run(addActivity(stop, name, { activityKey: key, dayOffset: day }));
    if (outcome === 'saved') showStatus(t('added', { name, day: dayName(stop, day) }));
  };

  return (
    <Panel title={t('listed', { city: stop.city.name })}>
      <div className="grid sm:grid-cols-3 gap-4">
        <TextField
          label={t('search')}
          type="search"
          value={filters.q}
          onChange={(event) => setFilters({ ...filters, q: event.target.value })}
        />
        <SelectField
          label={activity('category')}
          options={filterOptions(common('all'), ACTIVITY_CATEGORIES, (value) => activity(`categories.${value}`))}
          value={filters.category}
          onChange={(event) => setFilters({ ...filters, category: event.target.value })}
        />
        <TextField
          label={t('maxCost')}
          type="number"
          min={0}
          value={filters.maxCost}
          onChange={(event) => setFilters({ ...filters, maxCost: event.target.value })}
        />
      </div>
      {shown.length === 0 && <p role="status" className="field-hint">{t('noMatch')}</p>}
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {shown.map((each) => (
          <li key={each.key} className={`${CARD} flex flex-col`}>
            <Picture src={each.imageUrl} alt="" className="w-full h-36" />
            <div className="p-4 flex-1 flex flex-col gap-2 text-sm">
              <p className="text-xs font-semibold text-[var(--terracotta-dim)]">{activity(`categories.${each.category}`)}</p>
              <h3 className="font-display text-lg font-bold break-words text-[var(--deep-forest)]" dir="auto">{each.name}</h3>
              <p className="flex-1 line-clamp-3 text-[var(--text-secondary)]">{each.description}</p>
              <p className="text-xs text-[var(--text-muted)]">
                {formatDuration(each.durationMin)} · {priceText(each.costInr)}
              </p>
              {each.openingHours && <p className="text-xs break-words text-[var(--text-muted)]">{card('hours', { hours: each.openingHours })}</p>}
              <PhotoCredit of={each} />
              {stop.activities.some(({ activityKey }) => activityKey === each.key) && (
                <p className="text-xs font-semibold text-[var(--deep-forest)]">{t('planned')}</p>
              )}
              <Button variant="dark" busy={edit.adding} aria-label={t('add', { name: each.name })} onClick={() => void add(each)}>
                <Plus className="w-4 h-4" aria-hidden /> {t('addShort')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {found.length > shown.length && (
        <Button variant="outline" onClick={() => setAll(true)}>
          {card('showAll', { count: found.length })}
        </Button>
      )}
      <PlacesCredit of={activities} hours />
    </Panel>
  );
}

function matches({ name, description, category, costInr }: Activity, filters: { q: string; category: string; maxCost: string }) {
  return (
    plain(`${name} ${description}`).includes(plain(filters.q.trim())) &&
    (filters.category === '' || category === filters.category) &&
    (filters.maxCost === '' || (costInr !== null && costInr <= Number(filters.maxCost)))
  );
}

/** Without accents and capitals. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

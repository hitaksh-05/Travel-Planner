import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PhotoCredit } from '@/components/catalogue/PhotoCredit';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { WhenLoaded } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { Picture } from '@/components/ui/Picture';
import { useStatus } from '@/components/ui/Status';
import { fromPriceLevels } from '@/lib/data/countries';
import { useFormats } from '@/lib/client/useFormats';
import { useCities } from '@/lib/client/queries';
import { addStop } from '@/lib/client/tripEdits';
import type { City } from '@/lib/domain/types';
import type { TabProps } from './TripPage';

/** Puts more cities at the end of the route. The same city can be added again, for a trip that comes back to it. */
export function AddCity({ trip, edit }: Pick<TabProps, 'trip' | 'edit'>) {
  const whereIs = useWhereIs();
  const { formatRupees, countryName } = useFormats();
  const t = useTranslations('trip.addCity');
  const card = useTranslations('cityCard');
  const picker = useTranslations('newTrip.cities');
  const showStatus = useStatus();
  const [q, setQ] = useState('');
  const [nights, setNights] = useState('1');
  const cities = useCities({ q });

  const add = async (city: City) => {
    // Else a double press would add it twice.
    if (edit.adding) return;
    const wanted = Math.min(365, Math.max(0, Math.trunc(Number(nights) || 0)));
    if ((await edit.run(addStop(city, wanted))) === 'saved') showStatus(t('added', { name: city.name }));
  };

  /** With the place, if there are more of that name. */
  const labelOf = (city: City, all: City[]) =>
    all.filter(({ name }) => name === city.name).length > 1 ? `${city.name}, ${whereIs(city)}` : city.name;

  return (
    <Panel title={t('title')}>
      <div className="grid sm:grid-cols-[1fr_10rem] gap-4">
        <TextField
          label={picker('search')}
          type="search"
          placeholder={picker('searchExample')}
          value={q}
          maxLength={100}
          onChange={(event) => setQ(event.target.value)}
        />
        <TextField
          label={t('nights')}
          type="number"
          min={0}
          max={365}
          value={nights}
          onChange={(event) => setNights(event.target.value)}
        />
      </div>
      <WhenLoaded of={cities}>
        {(data) =>
          data.length === 0 ? (
            <p role="status" className="field-hint">{picker('none')}</p>
          ) : (
            <ul aria-label={picker('choices')} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[32rem] overflow-y-auto p-1 -m-1">
              {data.map((city) => (
                <li key={city.key} className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--peach-dim)] border border-[var(--border-subtle)]">
                  <Picture src={city.imageUrl} alt="" className="w-14 h-14 shrink-0 rounded-xl" />
                  <div className="flex-1 min-w-0 text-sm">
                    <h3 className="font-semibold break-words text-[var(--night)]">{city.name}</h3>
                    <p className="text-xs text-[var(--text-muted)]">{whereIs(city)}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {card('daily', { amount: formatRupees(city.dailyCostInr) })}.{' '}
                      {city.costFromCountry
              ? card(fromPriceLevels(city.countryCode) ? 'noteWorldBank' : 'noteCountry', {
                  country: countryName(city.countryCode, city.countryName),
                })
              : card('note')}
                    </p>
                    <PhotoCredit of={city} />
                    {trip.stops.some((stop) => stop.city.key === city.key) && (
                      <p className="text-xs font-semibold text-[var(--rust-deep)]">{t('onRoute')}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={t('add', { name: labelOf(city, data) })}
                    aria-disabled={edit.adding || undefined}
                    onClick={() => void add(city)}
                    className="icon-button !m-0 bg-[var(--night)] text-[var(--paper)] hover:text-[var(--night)] aria-disabled:opacity-60"
                  >
                    <Plus className="w-5 h-5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </WhenLoaded>
    </Panel>
  );
}

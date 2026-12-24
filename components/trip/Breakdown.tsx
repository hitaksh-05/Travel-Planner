import { useTranslations } from 'next-intl';
import { Panel } from '@/components/ui/Panel';
import { formatMoney } from '@/lib/client/format';
import type { TripView } from '@/lib/domain/types';
import { isTravel } from './legText';
import { CATEGORIES, CATEGORY_COLOURS } from './categories';

/** The total by category, as one bar and as a list that has all the figures. */
export function Breakdown({ trip }: { trip: TripView }) {
  const t = useTranslations('trip.budget');
  const { currency } = trip;
  const { categories, totalMinor: total } = trip.budget;
  return (
    <Panel title={t('breakdown')}>
      {total > 0 && (
        <div aria-hidden className="flex gap-0.5 h-2 rounded-full overflow-hidden">
          {CATEGORIES.filter((name) => categories[name].totalMinor > 0).map((name) => (
            <span key={name} style={{ flexGrow: categories[name].totalMinor / total, background: CATEGORY_COLOURS[name] }} />
          ))}
        </div>
      )}
      <ul className="divide-y divide-[var(--border-subtle)]">
        {CATEGORIES.map((name) => {
          const { totalMinor, estimateMinor } = categories[name];
          return (
            <li key={name} className="flex items-baseline gap-3 py-3 text-sm">
              <span aria-hidden data-swatch className="w-3 h-3 shrink-0 rounded-sm" style={{ background: CATEGORY_COLOURS[name] }} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[var(--deep-forest)]">{t(`categories.${name}`)}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  <Estimated total={totalMinor} estimate={estimateMinor} currency={currency} />
                </p>
              </div>
              <span className="tabular-nums font-semibold text-[var(--deep-forest)]">{formatMoney(totalMinor, currency)}</span>
              <span className="w-10 text-right tabular-nums text-xs text-[var(--text-muted)]">
                {t('share', { percent: total === 0 ? 0 : Math.round((totalMinor / total) * 100) })}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Estimated({ total, estimate, currency }: { total: number; estimate: number; currency: string }) {
  const t = useTranslations('trip.budget');
  if (estimate === 0) return null;
  return estimate === total ? t('allEstimate') : t('partEstimate', { amount: formatMoney(estimate, currency) });
}

/** The total leaves these out, so it is too low. */
export function UnpricedNote({ trip }: { trip: TripView }) {
  const t = useTranslations('trip.budget');
  const { unpricedActivities: count } = trip.budget;
  return count > 0 && <p>{t('unpriced', { count })}</p>;
}

/** Travel has no estimate, so a total without all travel costs is too low. */
export function TravelCostNote({ trip }: { trip: TripView }) {
  const t = useTranslations('trip.budget');
  const legs = trip.legs.filter((leg) => isTravel(trip, leg));
  const unknown = legs.filter(({ costMinor }) => costMinor === null).length;
  const hasExpense = trip.expenses.some(({ category }) => category === 'transport');
  if (legs.length > 0 ? unknown === 0 : hasExpense) return null;
  return <p>{hasExpense || unknown < legs.length ? t('travelPartly', { count: unknown }) : t('travelMissing')}</p>;
}

import { useTranslations } from 'next-intl';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import { setEstimate } from '@/lib/client/moneyEdits';
import type { TabProps } from './TripPage';

/** Where `WaysToSave` links to. */
export const ESTIMATES_ID = 'estimates';

/** Nothing but these switches and the answer to "does it replace the estimate?" turns one on or off. */
export function Estimates({ trip, edit }: Pick<TabProps, 'trip' | 'edit'>) {
  const { formatMoney } = useFormats();
  const t = useTranslations('trip.budget.estimates');
  const estimates = [
    { category: 'accommodation', on: trip.estimateAccommodation },
    { category: 'food', on: trip.estimateFood },
  ] as const;
  return (
    <div id={ESTIMATES_ID} className="scroll-mt-32">
      <Panel title={t('title')}>
        <p className="text-sm text-[var(--text-muted)]">{t('text')}</p>
        {estimates.map(({ category, on }) => (
          <label key={category} className="flex items-center gap-3 min-h-11 text-sm has-enabled:cursor-pointer">
            <input
              type="checkbox"
              checked={on}
              disabled={!canEdit(trip)}
              onChange={(event) => void edit.run(setEstimate(category, event.target.checked))}
              className="w-5 h-5 shrink-0 accent-[var(--terracotta)]"
            />
            <span className="flex-1 font-semibold text-[var(--deep-forest)]">{t(category)}</span>
            <span className="text-right text-[var(--text-secondary)]">
              {on ? t('amount', { amount: formatMoney(trip.budget.categories[category].estimateMinor, trip.currency) }) : t('off')}
            </span>
          </label>
        ))}
      </Panel>
    </div>
  );
}

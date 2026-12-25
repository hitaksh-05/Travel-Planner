import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { lazy, Suspense, type ReactNode } from 'react';
import { Loading } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import type { TripView } from '@/lib/domain/types';
import { Breakdown, TravelCostNote } from './Breakdown';
import { UnpricedNote } from './UnpricedNote';
import { Currency } from './Currency';
import { Estimates } from './Estimates';
import { Expenses } from './Expenses';
import { tabPage } from './tabPage';
import type { TabProps } from './TripPage';

// Recharts is large, so it is only loaded for this tab.
const BudgetChart = lazy(() => import('./BudgetChart').then(({ BudgetChart }) => ({ default: BudgetChart })));
// Far down the page, so it does not add to what every trip loads at first.
const WaysToSave = lazy(() => import('./WaysToSave').then(({ WaysToSave }) => ({ default: WaysToSave })));

/** What the trip costs, and everything that changes it apart from activities. */
export function Budget(props: TabProps) {
  const { trip, edit } = props;
  return (
    <div className="space-y-8">
      <Summary trip={trip} />
      <Breakdown trip={trip} />
      <Expenses {...props} />
      <Estimates trip={trip} edit={edit} />
      <Days trip={trip} />
      <Suspense fallback={<Loading />}>
        <WaysToSave trip={trip} />
      </Suspense>
      {canEdit(trip) && <Currency trip={trip} edit={edit} />}
    </div>
  );
}

function Summary({ trip }: { trip: TripView }) {
  const { formatMoney } = useFormats();
  const t = useTranslations('trip.budget');
  const { currency, targetMinor } = trip;
  const { totalMinor, averageDailyMinor } = trip.budget;
  const money = (minor: number) => formatMoney(minor, currency);
  // Worked out here, so that a target and total on screen always fit together.
  const left = targetMinor === null ? null : targetMinor - totalMinor;
  return (
    <dl aria-label={t('summary')} className="grid sm:grid-cols-3 gap-4">
      <Fact label={t('total')} value={money(totalMinor)}>
        <TravelCostNote trip={trip} />
        <UnpricedNote count={trip.budget.unpricedActivities} />
      </Fact>
      <Fact label={t('perDay')} value={money(averageDailyMinor)} />
      <Fact label={t('target')} value={targetMinor === null ? t('noTarget') : money(targetMinor)}>
        {left === null || targetMinor === null ? (
          canEdit(trip) && (
            <Link href={tabPage(trip.id, 'overview')} className="underline">
              {t('setTarget')}
            </Link>
          )
        ) : (
          <p className={left < 0 ? 'font-semibold text-[var(--terracotta-dim)]' : ''}>
            {t(left < 0 ? 'over' : 'left', { amount: money(Math.abs(left)), target: money(targetMinor) })}
          </p>
        )}
      </Fact>
    </dl>
  );
}

function Fact({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="panel min-w-0">
      <dt className="text-xs uppercase tracking-wider text-[var(--text-muted)]">{label}</dt>
      <dd className="mt-1">
        <span className="font-display text-3xl font-bold break-words text-[var(--deep-forest)]">{value}</span>
        <div className="mt-1 text-xs text-[var(--text-muted)]">{children}</div>
      </dd>
    </div>
  );
}

function Days({ trip }: { trip: TripView }) {
  const { formatDate, formatMoney } = useFormats();
  const t = useTranslations('trip.budget.days');
  const { currency } = trip;
  const { days, unscheduledMinor } = trip.budget;
  return (
    <Panel title={t('title')}>
      <div role="img" aria-label={t('chart')} className="h-64">
        <Suspense fallback={<Loading />}>
          <BudgetChart days={days} currency={currency} />
        </Suspense>
      </div>
      {unscheduledMinor > 0 && (
        <p className="text-sm text-[var(--text-secondary)]">{t('unscheduled', { amount: formatMoney(unscheduledMinor, currency) })}</p>
      )}
      <details>
        <summary className="py-2 cursor-pointer text-sm font-semibold text-[var(--terracotta-dim)]">{t('table')}</summary>
        {/* Takes the focus, so that the keyboard can scroll it. */}
        <div role="region" aria-label={t('title')} tabIndex={0} className="max-h-96 overflow-y-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-[var(--text-muted)]">
              <tr>
                <th scope="col" className="py-2">{t('day')}</th>
                <th scope="col" className="py-2 text-right">{t('cost')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map(({ date, totalMinor }) => (
                <tr key={date} className="border-t border-[var(--border-subtle)]">
                  <th scope="row" className="py-2 text-left font-normal">{formatDate(date, 'day')}</th>
                  <td className="py-2 text-right">{formatMoney(totalMinor, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}

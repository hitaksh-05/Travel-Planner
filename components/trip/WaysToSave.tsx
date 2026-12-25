import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PlacesCredit } from '@/components/catalogue/PlacesNote';
import { Panel } from '@/components/ui/Panel';
import { useFormats } from '@/lib/client/useFormats';
import { legNames } from '@/lib/client/tripEdits';
import type { PlannedActivity, TripView } from '@/lib/domain/types';
import { ESTIMATES_ID } from './Estimates';
import { tabPage } from './tabPage';

const SHOWN = 5;

interface Cost {
  id: string;
  name: string;
  /** What kind of cost it is, if the name does not say so. */
  kind?: string;
  /** For the whole group. */
  minor: number;
  href: string;
  /** Whose list it is from, if it has to be credited. */
  source?: PlannedActivity['source'];
}

/** The largest costs, with the way to each. It changes nothing and promises nothing. */
export function WaysToSave({ trip }: { trip: TripView }) {
  const { formatMoney } = useFormats();
  const t = useTranslations('trip.budget');
  const legs = useTranslations('trip.leg');
  const { currency, travellers } = trip;
  const budgetTab = tabPage(trip.id, 'budget');
  const costs: Cost[] = [
    ...(['accommodation', 'food'] as const).map((category) => ({
      id: category,
      name: t('save.estimate', { category: t(`categories.${category}`) }),
      minor: trip.budget.categories[category].estimateMinor,
      href: `${budgetTab}#${ESTIMATES_ID}`,
    })),
    ...trip.expenses.map(({ id, title, amountMinor }) => ({
      id,
      name: title,
      kind: t('save.expense'),
      minor: amountMinor,
      href: `${budgetTab}#expense-${id}`,
    })),
    ...trip.legs.map((leg) => ({
      id: `leg-${leg.fromStopId}`,
      name: legs('name', legNames(trip, leg)),
      kind: t('save.travel'),
      minor: leg.costMinor ?? 0,
      href: `${tabPage(trip.id, 'destinations')}#leg-${leg.fromStopId}`,
    })),
    ...trip.stops.flatMap(({ city, activities }) =>
      activities.map(({ id, name, costMinor, costBasis, source }) => ({
        id,
        name,
        kind: t('save.activity', { city: city.name }),
        minor: (costMinor ?? 0) * (costBasis === 'person' ? travellers : 1),
        href: `${tabPage(trip.id, 'itinerary')}#activity-${id}`,
        source,
      })),
    ),
  ];
  const largest = costs.filter(({ minor }) => minor > 0).sort((a, b) => b.minor - a.minor).slice(0, SHOWN);
  return (
    <Panel title={t('save.title')}>
      <p className="text-sm text-[var(--text-muted)]">{largest.length > 0 ? t('save.text') : t('save.none')}</p>
      <ol className="divide-y divide-[var(--border-subtle)]">
        {largest.map(({ id, name, kind, minor, href }) => (
          <li key={id}>
            <Link href={href} className="flex items-center gap-3 py-3 text-sm hover:underline">
              <span className="flex-1 min-w-0">
                <span dir="auto" className="block font-semibold break-words text-[var(--deep-forest)]">{name}</span>
                {kind && <span className="block text-xs text-[var(--text-muted)]">{kind}</span>}
              </span>
              <span className="font-semibold tabular-nums text-[var(--deep-forest)]">{formatMoney(minor, currency)}</span>
              <ArrowRight className="w-4 h-4 shrink-0 text-[var(--terracotta)]" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
      <PlacesCredit of={largest.map(({ source = null }) => ({ source }))} />
    </Panel>
  );
}

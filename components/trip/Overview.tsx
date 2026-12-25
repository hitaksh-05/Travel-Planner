import { ArrowRight, MapPin, Pencil, Sparkles, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Loading } from '@/components/ui/Feedback';
import { MORE_LINK } from '@/components/ui/Page';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import { hasTyped } from '@/lib/client/useTyped';
import type { TripView } from '@/lib/domain/types';
import { TravelCostNote } from './Breakdown';
import { detailsDraft } from './detailsDraft';
import { StillToPlan } from './StillToPlan';
import { tabPage } from './tabPage';
import { UnpricedNote } from './UnpricedNote';
import type { TabProps } from './TripPage';

// Opened rarely, and its fields are many.
const DetailsForm = lazy(() => import('./DetailsForm'));

export function Overview({ me, trip, edit }: TabProps) {
  const whereIs = useWhereIs();
  const { formatDate } = useFormats();
  const t = useTranslations('trip.overview');
  const [editing, setEditing] = useState(() => hasTyped(me.id, detailsDraft(trip.id)));
  return (
    <div className="space-y-8">
      <Numbers trip={trip} />
      <Panel title={t('route')}>
        {trip.stops.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">{t(canEdit(trip) ? 'noCities' : 'noRoute')}</p>
        ) : (
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {trip.stops.map(({ id, city, nights, arrival, departure }, i) => (
              <li key={id} className="p-5 rounded-2xl space-y-1 text-sm bg-[var(--ivory-dim)] border border-[var(--border-subtle)]">
                <p className="text-xs font-semibold text-[var(--terracotta)]">{i + 1}</p>
                <h3 className="font-display text-lg font-bold break-words text-[var(--deep-forest)]">{city.name}</h3>
                <p className="text-[var(--text-muted)]">{whereIs(city)}</p>
                <p className="text-[var(--text-secondary)]">
                  {formatDate(arrival, 'day')} – {formatDate(departure, 'day')} · <Nights count={nights} />
                </p>
              </li>
            ))}
          </ol>
        )}
        <StillToPlan nights={trip.unplannedNights} />
        {canEdit(trip) && (
          <Link href={tabPage(trip.id, 'destinations')} className={MORE_LINK}>
            {t('manage')} <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        )}
      </Panel>
      <Panel title={t('details')}>
        {editing && canEdit(trip) ? (
          <Suspense fallback={<Loading />}>
            <DetailsForm me={me} trip={trip} edit={edit} onClose={() => setEditing(false)} />
          </Suspense>
        ) : (
          <>
            <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-[var(--text-secondary)]">
              {trip.note || t('noNote')}
            </p>
            {canEdit(trip) && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="w-4 h-4" aria-hidden /> {t('edit')}
              </Button>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}

export function Nights({ count }: { count: number }) {
  const t = useTranslations();
  return count === 0 ? t('newTrip.cities.dayVisit') : t('common.nights', { count });
}

function Numbers({ trip }: { trip: TripView }) {
  const { formatMoney } = useFormats();
  const t = useTranslations('trip.overview');
  const { targetMinor, currency } = trip;
  const { totalMinor } = trip.budget;
  const activities = trip.stops.reduce((sum, stop) => sum + stop.activities.length, 0);
  return (
    <dl className="grid sm:grid-cols-3 gap-4">
      <Fact label={t('cities')} icon={<MapPin className="w-6 h-6" />} value={trip.stops.length} />
      <Fact label={t('activities')} icon={<Sparkles className="w-6 h-6" />} value={activities} />
      <Fact label={t('total')} icon={<Wallet className="w-6 h-6" />} value={formatMoney(totalMinor, currency)}>
        <p>{t('totalNote')}</p>
        <TravelCostNote trip={trip} />
        <UnpricedNote count={trip.budget.unpricedActivities} />
        {targetMinor !== null && <p>{t('target', { amount: formatMoney(targetMinor, currency) })}</p>}
        {targetMinor !== null && totalMinor > targetMinor && (
          <p className="font-semibold text-[var(--terracotta-dim)]">{t('over', { amount: formatMoney(totalMinor - targetMinor, currency) })}</p>
        )}
      </Fact>
    </dl>
  );
}

function Fact({ label, value, icon, children }: { label: string; value: ReactNode; icon: ReactNode; children?: ReactNode }) {
  return (
    <div className="panel relative min-w-0">
      <dt className="pr-15 text-xs uppercase tracking-wider text-[var(--text-muted)]">
        {label}
        <span aria-hidden className="absolute top-6 right-6 p-3 rounded-xl bg-[var(--sand-light)] text-[var(--terracotta)]">
          {icon}
        </span>
      </dt>
      <dd className="mt-1 pr-15">
        <span className="font-display text-3xl font-bold break-words text-[var(--deep-forest)]">{value}</span>
        <div className="mt-1 text-xs space-y-1 text-[var(--text-muted)]">{children}</div>
      </dd>
    </div>
  );
}

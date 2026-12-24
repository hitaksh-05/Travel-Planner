import { useTranslations } from 'next-intl';
import type { TripForm } from '@/lib/client/useTripForm';
import type { TripView } from '@/lib/domain/types';

/** What someone should know before they go on with a form: where its contents are from, and what they mean. */
export function FormNotes({ form, trip }: { form: Pick<TripForm<object>, 'restored' | 'currency'>; trip: TripView }) {
  const t = useTranslations('trip');
  return (
    <>
      {form.restored && <p role="status" className="field-hint">{t('restored')}</p>}
      {form.currency !== trip.currency && (
        <p role="status" className="text-sm font-semibold text-[var(--terracotta-dim)]">
          {t('oldCurrency', { typed: form.currency, now: trip.currency })}
        </p>
      )}
    </>
  );
}

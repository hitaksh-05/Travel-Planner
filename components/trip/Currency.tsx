import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { SelectField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useFormats } from '@/lib/client/useFormats';
import { changeCurrency } from '@/lib/client/moneyEdits';
import type { TabProps } from './TripPage';

/** Changing it converts every amount, so it asks first. */
export function Currency({ trip, edit }: Pick<TabProps, 'trip' | 'edit'>) {
  const { currencyOptions: CURRENCY_OPTIONS } = useFormats();
  const t = useTranslations('trip.budget.currency');
  const [chosen, setChosen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const wanted = chosen ?? trip.currency;
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('text', { currency: trip.currency })}</p>
      <div className="max-w-sm space-y-4">
        <SelectField label={t('label')} options={CURRENCY_OPTIONS} value={wanted} onChange={(event) => setChosen(event.target.value)} />
        {wanted !== trip.currency && <Button onClick={() => setAsking(true)}>{t('change', { currency: wanted })}</Button>}
      </div>
      {asking && (
        <Confirm
          title={t('confirmTitle', { currency: wanted })}
          action={t('convert')}
          busyText={t('convert')}
          run={async () => {
            // The page shows how it went. This window would cover its questions.
            void edit.run(changeCurrency(wanted));
            setChosen(null);
          }}
          onClose={() => setAsking(false)}
        >
          <p>{t('confirmText')}</p>
        </Confirm>
      )}
    </Panel>
  );
}

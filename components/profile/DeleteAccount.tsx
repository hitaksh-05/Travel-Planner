'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useLogOut } from '@/components/shell/Session';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useSend, useTrips } from '@/lib/client/queries';

export function DeleteAccount() {
  const t = useTranslations('profile.delete');
  const [asking, setAsking] = useState(false);
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-secondary)]">{t('text')}</p>
      <Button variant="danger" onClick={() => setAsking(true)}>
        {t('open')}
      </Button>
      {asking && <Question onClose={() => setAsking(false)} />}
    </Panel>
  );
}

function Question({ onClose }: { onClose(): void }) {
  const t = useTranslations('profile.delete');
  const common = useTranslations('common');
  const send = useSend();
  const { end } = useLogOut();
  // Without the number, if it is not known, it still says that all trips go.
  const trips = useTrips().data ?? [];
  const own = trips.filter(({ role }) => role === 'owner');
  const withOthers = own.filter(({ memberCount }) => memberCount > 1).length;
  const joined = trips.length - own.length;
  // "All your trips" would be wrong for someone who only has those of others.
  const saysOwn = own.length > 0 || joined === 0;
  const remove = async (values: FormData) => {
    await send('POST', '/api/v1/me/delete', { password: values.get('password') });
    end('/');
    return 'leaving' as const;
  };
  return (
    <Confirm title={t('question')} action={t('confirm')} busyText={common('deleting')} cancel={t('keep')} danger run={remove} onClose={onClose}>
      {(fields) => (
        <>
          <p>{t('lost')}</p>
          <ul className="list-disc pl-5 space-y-1 font-semibold text-[var(--deep-forest)]">
            <li>{t('items.profile')}</li>
            {saysOwn && <li>{t('items.trips', { count: own.length })}</li>}
            {withOthers > 0 && <li>{t('items.group', { count: withOthers })}</li>}
            {joined > 0 && <li>{t('items.joined', { count: joined })}</li>}
            <li>{t('items.saved')}</li>
            <li>{t('items.links')}</li>
          </ul>
          <p>{t('copies')}</p>
          <TextField
            label={t('password')}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            data-autofocus
            error={fields.password}
          />
        </>
      )}
    </Confirm>
  );
}

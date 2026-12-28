'use client';

import { useTranslations } from 'next-intl';
import { useLogOut } from '@/components/shell/Session';
import { Confirm } from '@/components/ui/Confirm';
import { TextField } from '@/components/ui/Field';
import { useSend, useTrips } from '@/lib/client/queries';

/** Says what goes with the account, and asks for the password. */
export default function DeleteAccountQuestion({ onClose }: { onClose(): void }) {
  const t = useTranslations('profile.delete');
  const common = useTranslations('common');
  const send = useSend();
  const { end } = useLogOut();
  // Until they are known, it says of all of them what may be true of some.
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
          <ul className="list-disc pl-5 space-y-1 font-semibold text-[var(--night)]">
            <li>{t('items.profile')}</li>
            {saysOwn && <li>{t('items.trips', { count: own.length })}</li>}
            {withOthers > 0 && <li>{t('items.group', { count: withOthers })}</li>}
            {joined > 0 && <li>{t('items.joined', { count: joined })}</li>}
            <li>{t('items.saved')}</li>
            <li>{t('items.links')}</li>
            <li>{t('items.friends')}</li>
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

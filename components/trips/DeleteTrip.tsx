'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Confirm } from '@/components/ui/Confirm';
import { useStatus } from '@/components/ui/Status';
import { ApiError } from '@/lib/client/api';
import { useSend } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import type { TripSummary } from '@/lib/domain/types';

/** Asks first, and says what goes with the trip. */
export function DeleteTrip({ trip, onClose }: { trip: TripSummary; onClose(): void }) {
  const t = useTranslations('trips.delete');
  const common = useTranslations('common');
  const client = useQueryClient();
  const send = useSend();
  const showStatus = useStatus();

  const remove = async () => {
    const reload = () => client.invalidateQueries({ queryKey: queryKeys.trips });
    try {
      await send('DELETE', `/api/v1/trips/${trip.id}`, { version: trip.version });
      showStatus(t('done'));
    } catch (error) {
      const code = error instanceof ApiError && error.code;
      if (code !== 'NOT_FOUND') {
        // Shows the trip as it is now, so that it can still be deleted knowingly.
        if (code === 'STALE_VERSION') await reload();
        throw error;
      }
      showStatus(t('gone'));
    }
    void reload();
  };

  return (
    <Confirm title={t('title')} action={t('confirm')} busyText={common('deleting')} danger run={remove} onClose={onClose}>
      <p className="break-words">{t('text', { title: trip.title })}</p>
      {trip.memberCount > 1 && <p className="font-semibold text-[var(--deep-forest)]">{t('members', { count: trip.memberCount - 1 })}</p>}
      {trip.isPublic && <p>{t('shared')}</p>}
    </Confirm>
  );
}

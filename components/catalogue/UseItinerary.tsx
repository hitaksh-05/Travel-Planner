'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError, Loading } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { formatDate } from '@/lib/client/format';
import { useMe, useSend } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { useClientToken } from '@/lib/client/useClientToken';
import { useForm } from '@/lib/client/useForm';
import { useToday } from '@/lib/client/useToday';
import { addDays, isDateStr, type DateStr } from '@/lib/domain/dates';
import { accountPage } from '@/lib/domain/pages';
import { startingDates } from '@/lib/domain/timing';
import type { TripView } from '@/lib/domain/types';

interface UseItineraryProps {
  itineraryKey: string;
  dayCount: number;
}

/** Makes a ready-made trip one's own. */
export function UseItinerary(props: UseItineraryProps) {
  const t = useTranslations('itineraries.use');
  const pathname = usePathname();
  const { me, error } = useMe();
  const today = useToday();
  return (
    <section aria-labelledby="use-itinerary" className="panel space-y-4">
      <h2 id="use-itinerary" className="font-display text-2xl font-bold text-[var(--deep-forest)]">
        {t('title')}
      </h2>
      <p className="text-sm text-[var(--text-secondary)]">{t('text')}</p>
      {me === null ? (
        <>
          <p className="text-sm text-[var(--text-secondary)]">{t('logInText')}</p>
          <Link href={accountPage('/login', pathname)} className={buttonClass('primary', 'w-full')}>
            {t('logIn')} <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </>
      ) : today && (me || error) ? (
        <Form {...props} today={today} />
      ) : (
        <Loading />
      )}
    </section>
  );
}

function Form({ itineraryKey, dayCount, today }: UseItineraryProps & { today: DateStr }) {
  const t = useTranslations('itineraries.use');
  const router = useRouter();
  const client = useQueryClient();
  const send = useSend();
  const token = useClientToken();
  const [startDate, setStartDate] = useState(() => startingDates(today).startDate);
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const trip = { startDate };
    const { id } = await send<TripView>('POST', `/api/v1/itineraries/${encodeURIComponent(itineraryKey)}/use`, {
      ...trip,
      clientToken: token.tokenFor(trip),
    });
    token.renew();
    void client.invalidateQueries({ queryKey: queryKeys.trips });
    router.push(`/trips/${id}`);
    return 'leaving';
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <TextField
        label={t('startDate')}
        name="startDate"
        type="date"
        required
        value={startDate}
        onChange={(event) => setStartDate(event.target.value)}
        hint={isDateStr(startDate) ? t('ends', { date: formatDate(addDays(startDate, dayCount - 1), 'date') }) : undefined}
        error={fields.startDate}
      />
      <FormError>{error}</FormError>
      <Button type="submit" busy={busy} className="w-full">
        {busy ? t('busy') : t('submit')}
        {!busy && <ArrowRight className="w-4 h-4" aria-hidden />}
      </Button>
    </form>
  );
}

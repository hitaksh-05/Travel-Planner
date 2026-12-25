'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError, Loading } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { useFormats } from '@/lib/client/useFormats';
import { useMe, useSend } from '@/lib/client/queries';
import { queryKeys } from '@/lib/client/queryClient';
import { useClientToken } from '@/lib/client/useClientToken';
import { useForm } from '@/lib/client/useForm';
import { useToday } from '@/lib/client/useToday';
import { addDays, isDateStr, type DateStr } from '@/lib/domain/dates';
import { accountPage } from '@/lib/domain/pages';
import { startingDates } from '@/lib/domain/timing';
import type { TripView } from '@/lib/domain/types';

interface MakeYoursProps {
  /** Of this part of the page. With one, people who had to log in come back to it and not to the top. */
  id?: string;
  /** Where its texts are. */
  texts: 'itineraries.use' | 'sharedTrip.copy';
  /** Takes the start date and answers with the new trip. */
  path: string;
  nights: number;
}

/** Makes a trip of one's own from a ready-made or shared one. */
export function MakeYours(props: MakeYoursProps) {
  const { id } = props;
  const titleId = useId();
  const t = useTranslations(props.texts);
  const returnTo = usePathname() + (id ? `#${id}` : '');
  const { me, error } = useMe();
  const today = useToday();
  return (
    <section id={id} aria-labelledby={titleId} className="panel scroll-mt-24 space-y-4">
      <h2 id={titleId} className="font-display text-2xl font-bold text-[var(--deep-forest)]">
        {t('title')}
      </h2>
      <p className="text-sm text-[var(--text-secondary)]">{t('text')}</p>
      {me === null ? (
        <>
          <p className="text-sm text-[var(--text-secondary)]">{t('logInText')}</p>
          <Link href={accountPage('/signup', returnTo)} className={buttonClass('primary', 'w-full')}>
            {t('signUp')} <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
          <Link href={accountPage('/login', returnTo)} className={buttonClass('outline', 'w-full')}>
            {t('logIn')}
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

function Form({ texts, path, nights, today }: MakeYoursProps & { today: DateStr }) {
  const { formatDate } = useFormats();
  const t = useTranslations(texts);
  const router = useRouter();
  const client = useQueryClient();
  const send = useSend();
  const token = useClientToken();
  const [startDate, setStartDate] = useState(() => startingDates(today).startDate);
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const trip = { startDate };
    const { id } = await send<TripView>('POST', path, { ...trip, clientToken: token.tokenFor(trip) });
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
        hint={isDateStr(startDate) ? t('ends', { date: formatDate(addDays(startDate, nights), 'date') }) : undefined}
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

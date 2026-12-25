'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LoadError, Loading } from '@/components/ui/Feedback';
import { Page, PageTitle } from '@/components/ui/Page';
import { useCity, useMe } from '@/lib/client/queries';
import { useToday } from '@/lib/client/useToday';
import { NewTripForm, type FormStart } from './NewTripForm';

/** `?city=rome` starts the route there. `start`, `end` and `budget` fill in the dates and the target. */
export function NewTrip() {
  const t = useTranslations('newTrip');
  const cityKey = useSearchParams().get('city');
  return (
    <Page narrow>
      <PageTitle city="bali" eyebrow={t('eyebrow')} title={t('title')} />
      {cityKey ? <WithCity cityKey={cityKey} /> : <WhenReady city={null} />}
    </Page>
  );
}

function WithCity({ cityKey }: { cityKey: string }) {
  const { data, error } = useCity(cityKey);
  if (!data && !error) return <Loading />;
  return <WhenReady city={data ?? 'missing'} />;
}

/** The form starts with the person's currency and dates, so it waits until both are known. */
function WhenReady({ city }: Pick<FormStart, 'city'>) {
  const { me, error, retry } = useMe();
  const today = useToday();
  if (error) return <LoadError error={error} retry={retry} />;
  if (!me || !today) return <Loading />;
  return <NewTripForm me={me} today={today} city={city} />;
}

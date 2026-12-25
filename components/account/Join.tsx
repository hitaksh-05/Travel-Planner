'use client';

import { useQuery } from '@tanstack/react-query';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError, LoadError, Loading } from '@/components/ui/Feedback';
import { api, ApiError } from '@/lib/client/api';
import { formatDate } from '@/lib/client/format';
import { dropInvitation, keepInvitation, readInvitation } from '@/lib/client/invitation';
import { goTo } from '@/lib/client/navigate';
import { useMe, useSend } from '@/lib/client/queries';
import { useForm } from '@/lib/client/useForm';
import { accountPage, HOME_PAGE } from '@/lib/domain/pages';
import type { InvitePreview, Me } from '@/lib/domain/types';
import en from '@/messages/en.json';
import group from '@/messages/en.group.json';
import { Heading } from './AccountPage';
import { useEmailedLink } from './useEmailedLink';

const texts = { ...en, ...group };

/** Where an invitation leads. The trip is only named to someone who is logged in. */
export function Join() {
  return (
    <NextIntlClientProvider locale="en" messages={texts} timeZone="UTC">
      <Invitation />
    </NextIntlClientProvider>
  );
}

function Invitation() {
  const t = useTranslations('join');
  const link = useEmailedLink();
  const { me, error, retry } = useMe();
  // Without one in the address, this may be the way back from logging in.
  const token = link && (link.token ?? readInvitation());
  useEffect(() => {
    if (link?.token) keepInvitation(link.token);
  }, [link]);

  if (token === null) return <Closed title={t('missingTitle')} text={t('missing')} />;
  if (error) return <LoadError error={error} retry={retry} />;
  if (token === undefined || me === undefined) return <Loading />;
  if (me === null) {
    return (
      <>
        <Heading title={t('title')} text={t('loggedOut')} />
        <div className="space-y-3">
          <a href={accountPage('/login', '/join')} className={buttonClass('primary', 'w-full')}>
            {t('logIn')}
          </a>
          <a href={accountPage('/signup', '/join')} className={buttonClass('ghost', 'w-full')}>
            {t('signUp')}
          </a>
        </div>
      </>
    );
  }
  return <Offer key={me.id} me={me} token={token} />;
}

function Closed({ title, text }: { title: string; text: string }) {
  const t = useTranslations('join');
  return (
    <>
      <Heading title={title} text={text} />
      <a href={HOME_PAGE} className={buttonClass('primary', 'w-full')}>
        {t('mine')}
      </a>
    </>
  );
}

const isInvalid = (error: unknown) => error instanceof ApiError && error.code === 'LINK_INVALID';

function Offer({ me, token }: { me: Me; token: string }) {
  const t = useTranslations('join');
  const send = useSend();
  const { data: offer, error, refetch } = useQuery({
    queryKey: ['invitation', me.id, token],
    queryFn: ({ signal }) => api<InvitePreview>('POST', '/api/v1/invites/preview', { token }, signal),
  });
  const form = useForm(async () => {
    try {
      const { tripId } = await send<{ tripId: string }>('POST', '/api/v1/invites/join', { token });
      dropInvitation();
      goTo(`/trips/${tripId}`);
      return 'leaving';
    } catch (failure) {
      // Withdrawn while this page was open.
      if (isInvalid(failure)) void refetch();
      throw failure;
    }
  });
  const closed = isInvalid(error);
  useEffect(() => {
    if (closed) dropInvitation();
  }, [closed]);

  if (closed) return <Closed title={t('invalidTitle')} text={t('invalid')} />;
  if (!offer) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Loading />;
  const { title, startDate, endDate, ownerName, role, tripId } = offer;
  return (
    <>
      <Heading title={t('title')} text={t('invited', { owner: ownerName })} />
      <div className="p-5 rounded-2xl space-y-1 border border-[rgba(245,241,232,0.2)]">
        <h2 dir="auto" className="font-display text-2xl font-bold break-words text-[var(--warm-ivory)]">{title}</h2>
        <p className="text-sm">{t('dates', { start: formatDate(startDate, 'date'), end: formatDate(endDate, 'date') })}</p>
      </div>
      {tripId ? (
        <>
          <p className="text-sm">{t('already')}</p>
          <a href={`/trips/${tripId}`} onClick={dropInvitation} className={buttonClass('primary', 'w-full')}>
            {t('open')}
          </a>
        </>
      ) : me.emailConfirmed ? (
        <form method="post" onSubmit={form.onSubmit} className="space-y-5 text-sm">
          <p>{t(`roles.${role}`)} {t('names')}</p>
          <FormError>{form.error}</FormError>
          <Button type="submit" busy={form.busy} className="w-full">
            {form.busy ? t('joining') : t('join')}
          </Button>
        </form>
      ) : (
        <div className="space-y-3 text-sm">
          <p>{t('unconfirmed')}</p>
          <p>
            <a href={HOME_PAGE} className="underline">
              {t('resend')}
            </a>
          </p>
        </div>
      )}
    </>
  );
}

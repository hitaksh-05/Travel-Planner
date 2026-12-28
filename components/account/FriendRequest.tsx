'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { FormError, LoadError, Loading } from '@/components/ui/Feedback';
import { api, ApiError } from '@/lib/client/api';
import { friendLink } from '@/lib/client/invitation';
import { goTo } from '@/lib/client/navigate';
import { useMe, useSend } from '@/lib/client/queries';
import { useForm } from '@/lib/client/useForm';
import { accountPage, HOME_PAGE } from '@/lib/domain/pages';
import type { FriendPreview, Me } from '@/lib/domain/types';
import { Heading } from './AccountPage';
import { useEmailedLink } from './useEmailedLink';

const FRIENDS_PAGE = '/profile?tab=friends';

/** Where a friend link leads. Its maker is only named to someone who is logged in. */
export function FriendRequest() {
  const t = useTranslations('friend');
  const link = useEmailedLink();
  const { me, error, retry } = useMe();
  // Without one in the address, this may be the way back from logging in.
  const token = link && (link.token ?? friendLink.read());
  useEffect(() => {
    if (link?.token) friendLink.keep(link.token);
  }, [link]);

  if (token === null) return <Closed title={t('missingTitle')} text={t('missing')} />;
  if (error) return <LoadError error={error} retry={retry} />;
  if (token === undefined || me === undefined) return <Loading />;
  if (me === null) {
    return (
      <>
        <Heading title={t('title')} text={t('loggedOut')} />
        <div className="space-y-3">
          <a href={accountPage('/login', '/friend')} className={buttonClass('primary', 'w-full')}>
            {t('logIn')}
          </a>
          <a href={accountPage('/signup', '/friend')} className={buttonClass('ghost', 'w-full')}>
            {t('signUp')}
          </a>
        </div>
      </>
    );
  }
  return <Offer key={me.id} me={me} token={token} />;
}

function Closed({ title, text }: { title: string; text: string }) {
  const t = useTranslations('friend');
  return (
    <>
      <Heading title={title} text={text} />
      <a href={FRIENDS_PAGE} className={buttonClass('primary', 'w-full')}>
        {t('mine')}
      </a>
    </>
  );
}

const isInvalid = (error: unknown) => error instanceof ApiError && error.code === 'LINK_INVALID';

function Offer({ me, token }: { me: Me; token: string }) {
  const t = useTranslations('friend');
  const send = useSend();
  const { data: offer, error, refetch } = useQuery({
    queryKey: ['friend-link', me.id, token],
    queryFn: ({ signal }) => api<FriendPreview>('POST', '/api/v1/friends/preview', { token }, signal),
  });
  const form = useForm(async () => {
    try {
      await send('POST', '/api/v1/friends/accept', { token });
      friendLink.drop();
      goTo(FRIENDS_PAGE);
      return 'leaving';
    } catch (failure) {
      // Used or withdrawn while this page was open.
      if (isInvalid(failure)) void refetch();
      throw failure;
    }
  });
  const closed = isInvalid(error);
  const settled = closed || (offer !== undefined && offer.state !== 'open');
  useEffect(() => {
    if (settled) friendLink.drop();
  }, [settled]);

  if (closed) return <Closed title={t('invalidTitle')} text={t('invalid')} />;
  if (!offer) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Loading />;
  const { name, state } = offer;
  if (state !== 'open') return <Closed title={t('title')} text={state === 'own' ? t('own') : t('already', { name })} />;
  return (
    <>
      <Heading title={t('title')} text={t('asks', { name })} />
      {me.emailConfirmed ? (
        <form method="post" onSubmit={form.onSubmit} className="space-y-5 text-sm">
          <p>{t('means')}</p>
          <FormError>{form.error}</FormError>
          <Button type="submit" busy={form.busy} className="w-full">
            {form.busy ? t('accepting') : t('accept')}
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

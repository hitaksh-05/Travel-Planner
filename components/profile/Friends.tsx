'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Link2, UserMinus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { CopyLink } from '@/components/trip/CopyLink';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { FormError, WhenLoaded } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { problemText } from '@/lib/client/errorText';
import { useGet, useSend } from '@/lib/client/queries';
import { useFormats } from '@/lib/client/useFormats';
import { useForm } from '@/lib/client/useForm';
import type { FriendList, Me } from '@/lib/domain/types';

const KEY = ['friends'];
const PATH = '/api/v1/friends';
type Friend = FriendList['friends'][number];

export function Friends({ me }: { me: Me }) {
  const list = useGet<FriendList>(KEY, PATH);
  return <WhenLoaded of={list}>{(data) => <Loaded me={me} list={data} />}</WhenLoaded>;
}

function Loaded({ me, list }: { me: Me; list: FriendList }) {
  const t = useTranslations('profile.friends');
  const { formatDate } = useFormats();
  const client = useQueryClient();
  const send = useSend();
  const showStatus = useStatus();
  const [asking, setAsking] = useState<Friend | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const show = async (next: FriendList) => {
    // An answer from before this change would undo it on screen.
    await client.cancelQueries({ queryKey: KEY });
    client.setQueryData(KEY, next);
  };
  const create = useForm(async () => {
    setToken(null);
    const made = await send<{ token: string; list: FriendList }>('POST', `${PATH}/links`);
    await show(made.list);
    setToken(made.token);
  });
  const remove = async ({ id, name }: Friend) => {
    await show(await send<FriendList>('DELETE', `${PATH}/${id}`));
    // Removing also withdraws the links, so a dead one must not stay on screen.
    setToken(null);
    showStatus(t('removed', { name }));
  };
  const withdraw = async (id: string) => {
    try {
      await show(await send<FriendList>('DELETE', `${PATH}/links/${id}`));
      setToken(null);
      showStatus(t('withdrawn'));
    } catch (failure) {
      showStatus(problemText(failure), 'error');
    }
  };
  const until = (expiresAt: string) => t('until', { date: formatDate(expiresAt.slice(0, 10), 'date') });
  return (
    <div className="space-y-6">
      <Panel title={t('title')}>
        <p className="text-sm text-[var(--text-muted)]">{t('text')}</p>
        {list.friends.length === 0 ? (
          <p className="text-sm font-semibold text-[var(--night)]">{t('none')}</p>
        ) : (
          <ul aria-label={t('title')} className="space-y-2">
            {list.friends.map((friend) => (
              <li key={friend.id} className="flex items-center gap-4 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
                <span dir="auto" className="flex-1 min-w-0 font-semibold break-words text-[var(--night)]">
                  {friend.name}
                </span>
                <button
                  type="button"
                  className="icon-button !m-0 text-[var(--rust-deep)]"
                  aria-label={t('remove', { name: friend.name })}
                  onClick={() => setAsking(friend)}
                >
                  <UserMinus className="w-4 h-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={t('add')}>
        {me.emailConfirmed ? (
          <form onSubmit={create.onSubmit} className="space-y-4">
            <p className="text-sm text-[var(--text-muted)]">{t('addText')}</p>
            <FormError>{create.error}</FormError>
            <Button type="submit" busy={create.busy}>
              <Link2 className="w-4 h-4" aria-hidden /> {t('create')}
            </Button>
          </form>
        ) : (
          <p className="text-sm font-semibold text-[var(--night)]">{t('unconfirmed')}</p>
        )}
        {token && (
          <div className="p-4 rounded-2xl space-y-3 bg-[var(--peach-dim)]">
            <CopyLink texts="profile.friends" label={t('link')} link={`${window.location.origin}/friend#${new URLSearchParams({ token })}`} />
            <p className="text-sm text-[var(--text-secondary)]">{t('once')}</p>
          </div>
        )}
        {list.links.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-display text-lg font-bold text-[var(--night)]">{t('open')}</h3>
            <ul className="space-y-2">
              {list.links.map(({ id, expiresAt }) => (
                <li key={id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
                  <span className="flex-1 basis-40 min-w-0">{until(expiresAt)}</span>
                  <Button variant="outline" aria-label={t('withdrawOne', { link: until(expiresAt) })} onClick={() => void withdraw(id)}>
                    {t('withdraw')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Panel>
      {asking && (
        <Confirm
          title={t('removeTitle', { name: asking.name })}
          action={t('removeAction')}
          busyText={t('removeAction')}
          danger
          run={() => remove(asking)}
          onClose={() => setAsking(null)}
        >
          <p>{t('removeText')}</p>
        </Confirm>
      )}
    </div>
  );
}

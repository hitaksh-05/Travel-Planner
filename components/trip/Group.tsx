import { useQueryClient } from '@tanstack/react-query';
import { Link2, LogOut, UserMinus, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { FormError, WhenLoaded } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { problemText } from '@/lib/client/errorText';
import { useFormats } from '@/lib/client/useFormats';
import { goTo } from '@/lib/client/navigate';
import { tripKey } from '@/lib/client/queryClient';
import { useForm } from '@/lib/client/useForm';
import { useTripPart, type TripPart } from '@/lib/client/useTripPart';
import type { GuestRole, TripGroup } from '@/lib/domain/types';
import { CopyLink } from './CopyLink';
import { Fair } from './Fair';
import { Ideas } from './Ideas';
import { MyBudget } from './MyBudget';
import type { TabProps } from './TripPage';

// Only loaded with this tab.
const MAX_MEMBERS = 20;
const GUEST_ROLES = ['editor', 'viewer'] as const satisfies GuestRole[];

/** Who is on the trip, where they could all go, what they suggest, and each one's private budget. */
export function Group(props: TabProps) {
  const { trip } = props;
  const client = useQueryClient();
  // Someone who is still alone waits for the first to join, which can take long.
  const part = useTripPart<TripGroup>(trip, 'members', trip.memberCount > 1 ? 'calm' : 'slow');
  const { data } = part.loaded;
  const count = data?.members.length;
  useEffect(() => {
    if (count !== undefined && count !== trip.memberCount) void client.invalidateQueries({ queryKey: tripKey(trip.id) });
    // Only when it changes here: the trip follows with the next answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  return (
    <>
      <div className="space-y-8">
        <WhenLoaded of={part.loaded}>
          {(group) => (
            <>
              <Members {...props} group={group} part={part} />
              {trip.role === 'owner' && (
                <>
                  <AddFriends {...props} group={group} part={part} />
                  <Invite {...props} group={group} part={part} />
                </>
              )}
            </>
          )}
        </WhenLoaded>
        <Fair trip={trip} />
        <Ideas {...props} />
        <MyBudget trip={trip} />
      </div>
    </>
  );
}

interface PartProps extends TabProps {
  group: TripGroup;
  part: TripPart<TripGroup>;
}
type Member = TripGroup['members'][number];

function Members({ me, trip, group, part }: PartProps) {
  const t = useTranslations('group.members');
  const showStatus = useStatus();
  const [asking, setAsking] = useState<Member | null>(null);
  const isOwner = trip.role === 'owner';
  const setRole = async ({ id, name }: Member, role: GuestRole) => {
    try {
      await part.change('PATCH', `/members/${id}`, { role });
      showStatus(t('changed', { name, role: t(`roles.${role}`) }));
    } catch (error) {
      showStatus(problemText(error), 'error');
    }
  };
  const isLeaving = asking?.id === me.id;
  const remove = async ({ id, name }: Member) => {
    await part.change<TripGroup | null>('DELETE', `/members/${id}`);
    if (id === me.id) {
      goTo('/trips');
      return 'leaving' as const;
    }
    showStatus(t('removed', { name }));
  };
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('text')}</p>
      <ul aria-label={t('title')} className="space-y-2">
        {group.members.map((member) => {
          const { id, name, role } = member;
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
              <span dir="auto" className="flex-1 basis-40 min-w-0 font-semibold break-words text-[var(--night)]">
                {id === me.id ? t('you', { name }) : name}
              </span>
              {isOwner && role !== 'owner' ? (
                <div className="flex items-center gap-2">
                  <select
                    aria-label={t('roleOf', { name })}
                    value={role}
                    onChange={(event) => void setRole(member, event.target.value as GuestRole)}
                    className="field-input !w-auto min-h-11 !py-1.5 !px-3"
                  >
                    {GUEST_ROLES.map((each) => (
                      <option key={each} value={each}>
                        {t(`roles.${each}`)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="icon-button !m-0 text-[var(--rust-deep)]"
                    aria-label={t('remove', { name })}
                    onClick={() => setAsking(member)}
                  >
                    <UserMinus className="w-4 h-4" aria-hidden />
                  </button>
                </div>
              ) : (
                <span className="text-[var(--text-secondary)]">{t(`roles.${role}`)}</span>
              )}
            </li>
          );
        })}
      </ul>
      {isOwner && group.members.length > 1 && <p className="text-xs text-[var(--text-muted)]">{t('roleHint')}</p>}
      {!isOwner && (
        <Button variant="outline" onClick={() => setAsking(group.members.find(({ id }) => id === me.id) ?? null)}>
          <LogOut className="w-4 h-4" aria-hidden /> {t('leave')}
        </Button>
      )}
      {asking && (
        <Confirm
          title={isLeaving ? t('leaveTitle') : t('removeTitle', { name: asking.name })}
          action={t(isLeaving ? 'leaveAction' : 'removeAction')}
          busyText={t(isLeaving ? 'leaveAction' : 'removeAction')}
          danger
          run={() => remove(asking)}
          onClose={() => setAsking(null)}
        >
          <p>{t(isLeaving ? 'leaveText' : 'removeText')}</p>
        </Confirm>
      )}
    </Panel>
  );
}

/** The owner's friends who are not on the trip, each one press away. */
function AddFriends({ me, group, part }: PartProps) {
  const t = useTranslations('group.addFriends');
  const roles = useTranslations('group.members.roles');
  const showStatus = useStatus();
  const [role, setRole] = useState<GuestRole>('editor');
  const [busy, setBusy] = useState(false);
  const add = async ({ id, name }: TripGroup['friends'][number]) => {
    setBusy(true);
    try {
      await part.change('POST', '/members', { userId: id, role });
      showStatus(t('added', { name }));
    } catch (failure) {
      showStatus(problemText(failure), 'error');
      // Perhaps they have left, or are no friend any more.
      part.reload();
    } finally {
      setBusy(false);
    }
  };
  const canAdd = me.emailConfirmed && group.friends.some(({ left }) => !left);
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t(group.friends.length > 0 ? 'text' : 'none')}</p>
      {canAdd && (
        <SelectField
          label={t('role')}
          options={GUEST_ROLES.map((each) => ({ value: each, label: roles(each) }))}
          value={role}
          onChange={(event) => setRole(event.target.value as GuestRole)}
        />
      )}
      {group.friends.length > 0 && (
        <ul className="space-y-2">
          {group.friends.map((friend) => (
            <li key={friend.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
              {friend.left ? (
                <span className="flex-1 basis-40 min-w-0 break-words">{t('left', { name: friend.name })}</span>
              ) : (
                <>
                  <span dir="auto" className="flex-1 basis-40 min-w-0 font-semibold break-words text-[var(--night)]">
                    {friend.name}
                  </span>
                  {me.emailConfirmed && (
                    <Button variant="outline" busy={busy} aria-label={t('add', { name: friend.name })} onClick={() => void add(friend)}>
                      <UserPlus className="w-4 h-4" aria-hidden /> {t('addShort')}
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm">
        <Link href="/profile?tab=friends" className="underline font-semibold text-[var(--rust)]">
          {t('mine')}
        </Link>
      </p>
    </Panel>
  );
}

function Invite({ me, group, part }: PartProps) {
  const { formatDate } = useFormats();
  const t = useTranslations('group.invite');
  const showStatus = useStatus();
  const [role, setRole] = useState<GuestRole>('editor');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const { onSubmit, busy, error, fields } = useForm(async () => {
    setToken(null);
    const to = email.trim();
    const answer = await part.change<{ token: string | null; group: TripGroup }>(
      'POST',
      '/invites',
      { role, ...(to && { email: to }) },
      ({ group }) => group,
    );
    setToken(answer.token);
    setEmail('');
    if (to) showStatus(t('sent'));
  });
  const inWords = ({ role, expiresAt }: TripGroup['invites'][number]) =>
    t('until', { role: t(`roles.${role}`), date: formatDate(expiresAt.slice(0, 10), 'date') });
  const withdraw = async (id: string) => {
    try {
      await part.change('DELETE', `/invites/${id}`);
      // It may be the one on screen, and showing a dead link helps nobody.
      setToken(null);
      showStatus(t('withdrawn'));
    } catch (failure) {
      showStatus(problemText(failure), 'error');
    }
  };
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('text', { max: MAX_MEMBERS })}</p>
      {me.emailConfirmed ? (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <SelectField
              label={t('role')}
              options={GUEST_ROLES.map((each) => ({ value: each, label: t(`roles.${each}`) }))}
              value={role}
              onChange={(event) => setRole(event.target.value as GuestRole)}
            />
            <TextField
              label={t('email')}
              hint={t('emailHint')}
              name="email"
              type="email"
              autoComplete="off"
              value={email}
              error={fields.email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <FormError>{error}</FormError>
          <Button type="submit" busy={busy}>
            <Link2 className="w-4 h-4" aria-hidden /> {email.trim() ? t('send') : t('create')}
          </Button>
        </form>
      ) : (
        <p className="text-sm font-semibold text-[var(--night)]">{t('unconfirmed')}</p>
      )}
      {token && (
        <div className="p-4 rounded-2xl space-y-3 bg-[var(--peach-dim)]">
          <CopyLink label={t('link')} link={`${window.location.origin}/join#${new URLSearchParams({ token })}`} />
          <p className="text-sm text-[var(--text-secondary)]">{t('once')}</p>
        </div>
      )}
      {group.invites.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-display text-lg font-bold text-[var(--night)]">{t('open')}</h3>
          <ul className="space-y-2">
            {group.invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
                <span className="flex-1 basis-40 min-w-0">{inWords(invite)}</span>
                <Button variant="outline" aria-label={t('withdrawOne', { link: inWords(invite) })} onClick={() => void withdraw(invite.id)}>
                  {t('withdraw')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Panel>
  );
}

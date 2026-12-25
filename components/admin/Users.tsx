'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { ApiError } from '@/lib/client/api';
import { useFormats } from '@/lib/client/useFormats';
import { useMe } from '@/lib/client/queries';
import { todayLocal } from '@/lib/domain/dates';
import type { AdminUser } from '@/lib/domain/types';
import { AdminList, Row } from './AdminList';
import { useAdminList, useAdminSend } from './useAdmin';

export function Users() {
  const { formatDate } = useFormats();
  const t = useTranslations('admin.users');
  const { me } = useMe();
  const list = useAdminList<AdminUser>('users');
  const [changing, setChanging] = useState<AdminUser | null>(null);
  return (
    <Panel title={t('title')}>
      <AdminList
        list={list}
        row={(user) => {
          const isAdmin = user.role === 'admin';
          const notes = [
            isAdmin && t('admin'),
            user.id === me?.id && t('you'),
            !user.emailConfirmed && t('unconfirmed'),
          ].filter(Boolean);
          return (
            <Row
              key={user.id}
              name={user.name}
              details={
                <>
                  <p>{user.email}</p>
                  <p>{t('joined', { date: formatDate(todayLocal(new Date(user.createdAt)), 'date') })}</p>
                  {notes.length > 0 && <p className="font-semibold text-[var(--terracotta)]">{notes.join(' · ')}</p>}
                </>
              }
            >
              {/* The server refuses both: removing oneself, and someone whose address may be mistyped. */}
              {user.id !== me?.id && (isAdmin || user.emailConfirmed) && (
                <Button
                  variant="outline"
                  className="!px-4"
                  aria-label={t(isAdmin ? 'demoteName' : 'promoteName', { name: user.name })}
                  onClick={() => setChanging(user)}
                >
                  {isAdmin ? t('demote') : t('promote')}
                </Button>
              )}
            </Row>
          );
        }}
      />
      {changing && <ChangeRole user={changing} onClose={() => setChanging(null)} />}
    </Panel>
  );
}

function ChangeRole({ user: { id, name, email, role }, onClose }: { user: AdminUser; onClose(): void }) {
  const t = useTranslations('admin.users');
  const common = useTranslations('common');
  const send = useAdminSend();
  const showStatus = useStatus();
  const [refusal, setRefusal] = useState<string | null>(null);
  const promote = role !== 'admin';
  const change = async () => {
    setRefusal(null);
    try {
      await send('PATCH', `/api/v1/admin/users/${id}`, { role: promote ? 'admin' : 'user' });
      showStatus(t('done'));
    } catch (error) {
      // The usual text speaks to the person whose address it is.
      if (error instanceof ApiError && error.code === 'EMAIL_UNCONFIRMED') setRefusal(t('mustConfirm'));
      throw error;
    }
  };
  return (
    <Confirm
      title={promote ? t('promoteTitle') : t('demoteTitle')}
      action={promote ? t('promote') : t('demote')}
      busyText={common('saving')}
      danger={!promote}
      problem={refusal}
      run={change}
      onClose={onClose}
    >
      <p className="break-words">{t(promote ? 'promoteText' : 'demoteText', { name, email })}</p>
    </Confirm>
  );
}

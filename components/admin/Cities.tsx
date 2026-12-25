'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { ApiError } from '@/lib/client/api';
import type { AdminCity } from '@/lib/domain/types';
import { AdminList, Row } from './AdminList';
import { CityForm } from './CityForm';
import { editButtonId, useAdminList, useAdminSend, useEditing } from './useAdmin';

export function Cities() {
  const whereIs = useWhereIs();
  const t = useTranslations('admin.cities');
  const [q, setQ] = useState('');
  const list = useAdminList<AdminCity>('cities', q);
  const { editing, edit, close } = useEditing<AdminCity>();
  const [deleting, setDeleting] = useState<AdminCity | null>(null);
  if (editing) return <CityForm city={editing === 'new' ? null : editing} onClose={close} />;
  return (
    <Panel title={t('title')}>
      <Button id={editButtonId('new')} onClick={() => edit('new')}>
        <Plus className="w-4 h-4" aria-hidden /> {t('add')}
      </Button>
      <TextField label={t('search')} type="search" value={q} maxLength={100} onChange={(event) => setQ(event.target.value)} />
      <AdminList
        list={list}
        row={(city) => (
          <Row key={city.key} name={city.name} details={[whereIs(city), city.region, city.key].join(' · ')}>
            <Button
              id={editButtonId(city)}
              variant="outline"
              className="!px-4"
              aria-label={t('editName', { name: city.name })}
              onClick={() => edit(city)}
            >
              {t('edit')}
            </Button>
            <Button variant="outline" className="!px-4" aria-label={t('deleteName', { name: city.name })} onClick={() => setDeleting(city)}>
              {t('delete')}
            </Button>
          </Row>
        )}
      />
      {deleting && <DeleteCity city={deleting} onClose={() => setDeleting(null)} />}
    </Panel>
  );
}

function DeleteCity({ city: { key, name }, onClose }: { city: AdminCity; onClose(): void }) {
  const t = useTranslations('admin.cities');
  const common = useTranslations('common');
  const send = useAdminSend();
  const showStatus = useStatus();
  const [inUse, setInUse] = useState<string | null>(null);
  const remove = async () => {
    setInUse(null);
    try {
      await send('DELETE', `/api/v1/admin/cities/${key}`);
      showStatus(t('deleted'));
    } catch (error) {
      if (error instanceof ApiError && error.code === 'IN_USE') {
        setInUse(t('inUse', error.details as { trips: number; itineraries: number }));
      }
      throw error;
    }
  };
  return (
    <Confirm title={t('deleteTitle')} action={t('delete')} busyText={common('deleting')} danger problem={inUse} run={remove} onClose={onClose}>
      <p>{t('deleteText', { name })}</p>
    </Confirm>
  );
}

'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { MORE_LINK } from '@/components/ui/Page';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { errorText } from '@/lib/client/errorText';
import type { AdminItinerary } from '@/lib/domain/types';
import { AdminList, Row } from './AdminList';
import { ItineraryForm } from './ItineraryForm';
import { editButtonId, useAdminList, useAdminSend, useEditing } from './useAdmin';

const pathOf = ({ key }: AdminItinerary) => `/api/v1/admin/itineraries/${key}`;

export function Itineraries() {
  const t = useTranslations('admin.itineraries');
  const list = useAdminList<AdminItinerary>('itineraries');
  const { editing, edit, close } = useEditing<AdminItinerary>();
  const [deleting, setDeleting] = useState<AdminItinerary | null>(null);
  if (editing) return <ItineraryForm itinerary={editing === 'new' ? null : editing} onClose={close} />;
  return (
    <Panel title={t('title')}>
      <div className="flex flex-wrap items-center gap-4">
        <Button id={editButtonId('new')} onClick={() => edit('new')}>
          <Plus className="w-4 h-4" aria-hidden /> {t('add')}
        </Button>
        <Link href="/itineraries" className={MORE_LINK}>
          {t('library')} <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </div>
      <AdminList
        list={list}
        row={(item) => (
          <ItineraryRow key={item.key} item={item} onEdit={() => edit(item)} onDelete={() => setDeleting(item)} />
        )}
      />
      {deleting && <DeleteItinerary itinerary={deleting} onClose={() => setDeleting(null)} />}
    </Panel>
  );
}

function ItineraryRow({ item, onEdit, onDelete }: { item: AdminItinerary; onEdit(): void; onDelete(): void }) {
  const t = useTranslations('admin.itineraries');
  const common = useTranslations('common');
  const send = useAdminSend();
  const showStatus = useStatus();
  const { mutate, isPending } = useMutation({
    mutationFn: (change: { featured: boolean } | { published: boolean }) => send('PATCH', pathOf(item), change),
    onSuccess: () => showStatus(common('saved')),
    onError: (error) => showStatus(errorText(error), 'error'),
  });
  const { title, published, featured } = item;
  const details = [
    item.region,
    common('days', { count: item.days.length }),
    published ? t('published') : t('draft'),
    ...(featured ? [t('featured')] : []),
  ];
  const look = { variant: 'outline', className: '!px-4' } as const;
  return (
    <Row name={title} details={details.join(' · ')}>
      <Button {...look} busy={isPending} onClick={() => mutate({ published: !published })}>
        {published ? t('unpublish') : t('publish')}
      </Button>
      <Button {...look} busy={isPending} onClick={() => mutate({ featured: !featured })}>
        {featured ? t('unfeature') : t('feature')}
      </Button>
      <Button {...look} id={editButtonId(item)} aria-label={t('editName', { name: title })} onClick={onEdit}>
        {t('edit')}
      </Button>
      <Button {...look} aria-label={t('deleteName', { name: title })} onClick={onDelete}>
        {t('delete')}
      </Button>
    </Row>
  );
}

function DeleteItinerary({ itinerary, onClose }: { itinerary: AdminItinerary; onClose(): void }) {
  const t = useTranslations('admin.itineraries');
  const common = useTranslations('common');
  const send = useAdminSend();
  const showStatus = useStatus();
  const remove = async () => {
    await send('DELETE', pathOf(itinerary));
    showStatus(t('deleted'));
  };
  return (
    <Confirm title={t('deleteTitle')} action={t('delete')} busyText={common('deleting')} danger run={remove} onClose={onClose}>
      <p>{t('deleteText', { name: itinerary.title })}</p>
    </Confirm>
  );
}

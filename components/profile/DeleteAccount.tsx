'use client';

import { useTranslations } from 'next-intl';
import { lazy, Suspense, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';

// Few people ever open it, so the page does not wait for it.
const Question = lazy(() => import('./DeleteAccountQuestion'));

export function DeleteAccount() {
  const t = useTranslations('profile.delete');
  const [asking, setAsking] = useState(false);
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-secondary)]">{t('text')}</p>
      <Button variant="danger" onClick={() => setAsking(true)}>
        {t('open')}
      </Button>
      <Suspense>{asking && <Question onClose={() => setAsking(false)} />}</Suspense>
    </Panel>
  );
}

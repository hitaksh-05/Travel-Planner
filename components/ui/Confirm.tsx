'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useForm } from '@/lib/client/useForm';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { FormError } from './Feedback';

interface ConfirmProps {
  title: string;
  /** What will happen, and what is lost. */
  children: ReactNode;
  /** On the button that goes ahead. */
  action: string;
  busyText: string;
  danger?: boolean;
  /** Closes the dialog when it is done. What it throws is shown inside. */
  run(): Promise<void>;
  onClose(): void;
}

/** Asks before something that cannot easily be undone. The focus starts on Cancel. */
export function Confirm({ title, children, action, busyText, danger = false, run, onClose }: ConfirmProps) {
  const t = useTranslations('common');
  const { onSubmit, busy, error } = useForm(async () => {
    await run();
    onClose();
  });
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <form onSubmit={onSubmit} className="space-y-4 text-sm text-[var(--text-secondary)]">
        {children}
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="outline" data-autofocus onClick={onClose} busy={busy}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>
            {busy ? busyText : action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

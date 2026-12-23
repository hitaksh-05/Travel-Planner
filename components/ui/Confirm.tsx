'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useForm } from '@/lib/client/useForm';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { FormError } from './Feedback';

interface ConfirmProps {
  title: string;
  /** What will happen, and what is lost. A function gets the texts for refused inputs, by name. */
  children: ReactNode | ((fields: Record<string, string>) => ReactNode);
  /** On the button that goes ahead. */
  action: string;
  busyText: string;
  /** Instead of "Cancel". */
  cancel?: string;
  danger?: boolean;
  /** Says better than the usual text why `run` failed. */
  problem?: string | null;
  /** Closes the dialog when it is done, unless another page is about to load. What it throws is shown inside. */
  run(values: FormData): Promise<void | 'leaving'>;
  onClose(): void;
}

/** Asks before something that cannot easily be undone. The focus starts on Cancel, or on an earlier `data-autofocus`. */
export function Confirm({ title, children, action, busyText, cancel, danger = false, problem, run, onClose }: ConfirmProps) {
  const t = useTranslations('common');
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    if ((await run(values)) === 'leaving') return 'leaving';
    onClose();
  });
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <form onSubmit={onSubmit} className="space-y-4 text-sm text-[var(--text-secondary)]">
        {typeof children === 'function' ? children(fields) : children}
        <FormError>{error && (problem ?? error)}</FormError>
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="outline" data-autofocus onClick={onClose} busy={busy}>
            {cancel ?? t('cancel')}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>
            {busy ? busyText : action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { DialogStatus } from './Status';

/**
 * A window over the page, there for as long as it is rendered. The browser keeps
 * the focus inside; it starts on the element with `data-autofocus`, if any, and
 * goes back to where it was at the end. Escape and the cross call
 * `onClose`, sometimes twice for one press.
 */
export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const t = useTranslations('ui');
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current!;
    const before = document.activeElement;
    open(element);
    return () => {
      element.close();
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="dialog"
      onCancel={(event) => {
        // Closing is up to the owner, who may still be saving.
        event.preventDefault();
        onClose();
      }}
      onClose={({ currentTarget }) => {
        // Chromium closes it on repeated Escapes, whatever `onCancel` does. Only the owner may, so it opens again.
        if (currentTarget.open) return;
        open(currentTarget);
        onClose();
      }}
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <h2 id={titleId} className="font-display text-2xl font-bold min-w-0 break-words">
          {title}
        </h2>
        <button type="button" className="icon-button" aria-label={t('close')} onClick={onClose}>
          <X className="w-5 h-5" aria-hidden />
        </button>
      </div>
      {children}
      <DialogStatus />
    </dialog>
  );
}

function open(dialog: HTMLDialogElement): void {
  dialog.showModal();
  dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
}

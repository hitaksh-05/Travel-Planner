'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useId, useState, type ReactNode } from 'react';

type Kind = 'info' | 'error';
type ShowStatus = (text: string, kind?: Kind) => void;

const ShowContext = createContext<ShowStatus>(() => {});

interface Place {
  message: { text: string; kind: Kind } | null;
  dismiss(): void;
  /** The open dialogs, the last one on top. */
  dialogs: string[];
  setDialogs(change: (dialogs: string[]) => string[]): void;
}
const PlaceContext = createContext<Place>({ message: null, dismiss: () => {}, dialogs: [], setDialogs: () => {} });

/**
 * Shows a short message at the bottom of the window and has screen readers read
 * it. A new one replaces the last. Errors stay until they are dismissed.
 */
export const useStatus = (): ShowStatus => useContext(ShowContext);

export function StatusProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Place['message']>(null);
  const [dialogs, setDialogs] = useState<string[]>([]);
  const show = useCallback<ShowStatus>((text, kind = 'info') => setMessage({ text, kind }), []);

  useEffect(() => {
    if (message?.kind !== 'info') return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <ShowContext value={show}>
      <PlaceContext value={{ message, dismiss: () => setMessage(null), dialogs, setDialogs }}>
        {children}
        <Region shown={dialogs.length === 0} />
      </PlaceContext>
    </ShowContext>
  );
}

/** For inside a dialog: everything outside an open one is covered, and silent for screen readers. */
export function DialogStatus() {
  const id = useId();
  const { dialogs, setDialogs } = useContext(PlaceContext);
  useEffect(() => {
    setDialogs((others) => [...others, id]);
    return () => setDialogs((all) => all.filter((other) => other !== id));
  }, [id, setDialogs]);
  return <Region shown={dialogs.at(-1) === id} />;
}

/** Always there, because a region that appears together with its text is often not read out. */
function Region({ shown }: { shown: boolean }) {
  const t = useTranslations('ui');
  const { message, dismiss } = useContext(PlaceContext);
  return (
    <div role="status" className="fixed bottom-4 inset-x-4 z-[60] flex justify-center pointer-events-none">
      {shown && message && (
        <div className={`status status-${message.kind}`}>
          <span className="min-w-0 break-words">{message.text}</span>
          <button type="button" className="icon-button" aria-label={t('dismiss')} onClick={dismiss}>
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

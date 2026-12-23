'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type Kind = 'info' | 'error';
type ShowStatus = (text: string, kind?: Kind) => void;

const StatusContext = createContext<ShowStatus>(() => {});

/**
 * Shows a short message at the bottom of the window and has screen readers read
 * it. A new one replaces the last. Errors stay until they are dismissed.
 */
export const useStatus = (): ShowStatus => useContext(StatusContext);

export function StatusProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('ui');
  const [message, setMessage] = useState<{ text: string; kind: Kind } | null>(null);
  const show = useCallback<ShowStatus>((text, kind = 'info') => setMessage({ text, kind }), []);

  useEffect(() => {
    if (message?.kind !== 'info') return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <StatusContext value={show}>
      {children}
      {/* Always there, because a region that appears together with its text is often not read out. */}
      <div role="status" className="fixed bottom-4 inset-x-4 z-[60] flex justify-center pointer-events-none">
        {message && (
          <div className={`status status-${message.kind}`}>
            <span className="min-w-0 break-words">{message.text}</span>
            <button type="button" className="icon-button" aria-label={t('dismiss')} onClick={() => setMessage(null)}>
              <X className="w-4 h-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </StatusContext>
  );
}

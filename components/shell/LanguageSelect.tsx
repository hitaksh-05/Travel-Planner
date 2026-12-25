'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useStatus } from '@/components/ui/Status';
import { api } from '@/lib/client/api';
import { errorText } from '@/lib/client/errorText';
import { reload } from '@/lib/client/navigate';
import { isLocale, LOCALE_NAMES, LOCALES } from '@/lib/domain/locale';

/**
 * Choosing one loads the page again, in that language. The arrow keys of a closed
 * list choose as they go, so from the keyboard it waits for Enter or for leaving.
 */
export function LanguageSelect({ className = '' }: { className?: string }) {
  const t = useTranslations('nav');
  const locale = useLocale();
  const showStatus = useStatus();
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const byKeyboard = useRef(false);
  const choose = async (chosen: string) => {
    if (!isLocale(chosen) || chosen === locale) return;
    setBusy(true);
    try {
      await api('POST', '/api/v1/language', { locale: chosen });
      reload();
    } catch (error) {
      showStatus(errorText(error));
      setPicked(null);
      setBusy(false);
    }
  };
  return (
    <select
      aria-label={t('language')}
      className={`language-select ${className}`}
      value={picked ?? locale}
      disabled={busy}
      onPointerDown={() => (byKeyboard.current = false)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          if (picked) void choose(picked);
        } else if (event.key === 'Escape') setPicked(null);
        else if (event.key !== 'Tab') byKeyboard.current = true;
      }}
      onBlur={() => picked && void choose(picked)}
      onChange={(event) => {
        setPicked(event.target.value);
        if (!byKeyboard.current) void choose(event.target.value);
      }}
    >
      {LOCALES.map((each) => (
        <option key={each} value={each} lang={each}>
          {LOCALE_NAMES[each]}
        </option>
      ))}
    </select>
  );
}

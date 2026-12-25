'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useStatus } from '@/components/ui/Status';
import { api } from '@/lib/client/api';
import { errorText } from '@/lib/client/errorText';
import { reload } from '@/lib/client/navigate';
import { isLocale, LOCALE_NAMES, LOCALES } from '@/lib/domain/locale';

/** Choosing one loads the page again, in that language. */
export function LanguageSelect({ className = '' }: { className?: string }) {
  const t = useTranslations('nav');
  const locale = useLocale();
  const showStatus = useStatus();
  const [busy, setBusy] = useState(false);
  const choose = async (chosen: string) => {
    if (!isLocale(chosen)) return;
    setBusy(true);
    try {
      await api('POST', '/api/v1/language', { locale: chosen });
      reload();
    } catch (error) {
      showStatus(errorText(error));
      setBusy(false);
    }
  };
  return (
    <select
      aria-label={t('language')}
      className={`language-select ${className}`}
      value={locale}
      disabled={busy}
      onChange={(event) => void choose(event.target.value)}
    >
      {LOCALES.map((each) => (
        <option key={each} value={each} lang={each}>
          {LOCALE_NAMES[each]}
        </option>
      ))}
    </select>
  );
}

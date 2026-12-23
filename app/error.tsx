'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { reportFault } from '@/lib/client/monitoring';

/** Never shows the error's own text, which is not written for visitors. The reference finds it in the server's log. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset(): void }) {
  const t = useTranslations('crash');
  useEffect(() => reportFault(error), [error]);
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16">
      <div role="alert" className="panel max-w-md w-full text-center space-y-6 sm:p-12">
        <AlertTriangle className="w-10 h-10 mx-auto text-[var(--terracotta)]" aria-hidden />
        <div className="space-y-2">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 className="font-display text-3xl font-bold text-[var(--deep-forest)]">{t('title')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('text')}</p>
          {error.digest && <p className="text-xs text-[var(--text-muted)]">{t('reference', { ref: error.digest })}</p>}
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button onClick={reset}>
            <RotateCcw className="w-4 h-4" aria-hidden /> {t('retry')}
          </Button>
          <Link href="/" className={buttonClass('dark')}>
            {t('home')}
          </Link>
        </div>
      </div>
    </div>
  );
}

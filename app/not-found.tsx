import { Compass, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/Button';
import en from '@/messages/en.json';

export const metadata: Metadata = { title: en.notFound.pageTitle };

export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-6 py-16">
      <div className="text-center space-y-10 max-w-lg">
        <div className="w-32 h-32 mx-auto rounded-full flex items-center justify-center bg-[var(--ivory-dim)] border-2 border-[var(--border-subtle)]">
          <Compass className="w-16 h-16 animate-spin-slow opacity-60 text-[var(--deep-forest)]" aria-hidden />
        </div>
        <div className="space-y-4">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 className="font-display text-4xl sm:text-6xl font-bold leading-tight tracking-tight text-[var(--deep-forest)]">
            {t.rich('title', { em: (text) => <em className="block">{text}</em> })}
          </h1>
          <p className="text-lg text-[var(--text-secondary)]">{t('text')}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/" className={buttonClass('primary')}>
            <MapPin className="w-4 h-4" aria-hidden /> {t('home')}
          </Link>
          <Link href="/dashboard" className={buttonClass('dark')}>
            {t('dashboard')}
          </Link>
        </div>
      </div>
    </div>
  );
}

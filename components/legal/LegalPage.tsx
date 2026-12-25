import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createTranslator } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { formatsFor } from '@/lib/client/format';
import type { Locale } from '@/lib/domain/locale';
import { env } from '@/lib/server/env';
import { partners } from '@/lib/server/partners';
import { serverTexts } from '@/lib/server/texts';
import legal from '@/messages/en.legal.json';

/** When the texts last changed. */
const UPDATED = '2026-12-25';

/** The privacy policy, the terms, or what the booking links do. The texts are drafts until the owner has reviewed them. */
export async function LegalPage({ page }: { page: 'privacy' | 'terms' | 'disclosure' }) {
  // The contact address is a setting of the running server, not of the build.
  await connection();
  const address = env().CONTACT_EMAIL;
  const locale = (await getLocale()) as Locale;
  const t = createTranslator({ locale, messages: await serverTexts(locale), namespace: 'legal' });
  // The body is English for everyone, because no translation of it has been reviewed.
  const { title, intro, sections } = legal[page];
  // Of the two on money, the one that is true here.
  const untrue = Object.values(partners()).some(Boolean) ? 'free' : 'earns';
  const h2 = 'font-display text-xl font-bold pt-2 text-[var(--deep-forest)]';
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <Link href="/" className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-[var(--deep-forest)]">
        <ArrowLeft className="w-4 h-4" aria-hidden />
        {t('back')}
      </Link>
      <article className="panel sm:p-12 space-y-6 text-[var(--text-secondary)]">
        <header className="space-y-2">
          <h1 lang="en" className="font-display text-3xl sm:text-4xl font-bold text-[var(--deep-forest)]">{title}</h1>
          <p className="text-xs text-[var(--text-muted)]">{t('updated', { date: formatsFor(locale).formatDate(UPDATED, 'date') })}</p>
          <p className="text-sm font-semibold rounded-xl px-4 py-3 bg-[var(--sand-light)] text-[var(--deep-forest)]">
            {t('draft')}
          </p>
          {locale !== 'en' && <p className="text-sm">{t('englishOnly')}</p>}
        </header>
        <p lang="en">{intro}</p>
        {Object.entries(sections).filter(([key]) => key !== untrue).map(([key, section]) => (
          <section key={key} lang="en" className="space-y-3">
            <h2 className={h2}>{section.title}</h2>
            <ul className="list-disc pl-5 space-y-2">
              {Object.entries(section.items).map(([item, text]) => (
                <li key={item}>{text}</li>
              ))}
            </ul>
          </section>
        ))}
        <section id="contact" className="scroll-mt-20 space-y-3">
          <h2 className={h2}>{t('contactTitle')}</h2>
          <p className="break-words">
            {t.rich('contactText', {
              address,
              mail: (text) => (
                <a href={`mailto:${address}`} className="underline font-semibold text-[var(--terracotta)]">
                  {text}
                </a>
              ),
            })}
          </p>
        </section>
      </article>
    </div>
  );
}

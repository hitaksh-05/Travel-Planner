import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Copyright } from '@/components/shell/Copyright';
import { LanguageSelect } from '@/components/shell/LanguageSelect';
import { Cover } from '@/components/catalogue/Cover';
import { CloudBank } from '@/components/landing/Painting';

/**
 * The dark page around the forms for accounts. `aside` stands beside the form on wide screens.
 * `languages` offers the choice of language, which loads the page again: not for pages opened
 * by a link from an email, whose token would be lost with that.
 */
export function AccountPage({ picture, aside, languages = false, children }: { picture: string; aside: ReactNode; languages?: boolean; children: ReactNode }) {
  const t = useTranslations('site');
  const logo = 'font-display text-2xl font-bold text-[var(--paper)]';
  return (
    <div className="on-dark min-h-screen flex bg-[var(--night)] text-[var(--night-text)]">
      <div className="hidden lg:flex flex-col justify-between p-16 w-1/2 relative overflow-hidden bg-[var(--night-mid)]">
        <div className="absolute inset-0">
          <Cover src={picture} city="paris" className="account-art h-full" />
          <CloudBank seed={8} className="sky-clouds" />
        </div>
        <Link href="/" className={`relative ${logo}`}>
          {t('name')}
        </Link>
        <div className="relative space-y-4">{aside}</div>
        <p className="relative text-xs"><Copyright /></p>
      </div>
      <div className="account-side flex-1 min-w-0 flex items-center justify-center px-5 py-10 sm:p-8">
        <div className="w-full max-w-md space-y-8">
          <div className={`flex items-center justify-between gap-4 ${languages ? '' : 'lg:hidden'}`}>
            <Link href="/" className={`lg:invisible ${logo}`}>
              {t('name')}
            </Link>
            {languages && <LanguageSelect />}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function AsideTitle({ children }: { children: ReactNode }) {
  return <p className="font-display text-5xl font-bold leading-tight text-[var(--paper)]">{children}</p>;
}

/** `focus` moves the focus here when the text replaces a form, so that screen readers read it. */
export function Heading({ title, text, focus = false }: { title: string; text: ReactNode; focus?: boolean }) {
  return (
    <div>
      <h1
        tabIndex={-1}
        ref={focus ? (heading) => heading?.focus() : undefined}
        className="font-display text-4xl font-bold mb-2 outline-none text-[var(--paper)]"
      >
        {title}
      </h1>
      <p className="text-sm break-words">{text}</p>
    </div>
  );
}

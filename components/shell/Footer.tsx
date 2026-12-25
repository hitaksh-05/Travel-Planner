import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Copyright } from './Copyright';
import { InstallHint } from './InstallHint';

export function Footer({ dark }: { dark: boolean }) {
  const t = useTranslations();
  const links = [
    { href: '/privacy', label: t('nav.privacy') },
    { href: '/terms', label: t('nav.terms') },
    // The address itself is a setting that only the server knows.
    { href: '/privacy#contact', label: t('nav.contact') },
  ];
  return (
    <footer
      className={`border-t py-10 ${dark ? 'on-dark' : ''}`}
      style={
        dark
          ? { background: 'var(--night)', borderColor: 'rgba(247,217,198,0.1)', color: 'var(--night-dim)' }
          : { background: 'var(--paper)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }
      }
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <Link
          href="/"
          className="font-display text-xl font-bold"
          style={{ color: dark ? 'var(--paper)' : 'var(--night)' }}
        >
          {t('site.name')}
        </Link>
        <nav aria-label={t('nav.footer')} className="flex items-center gap-2 text-sm">
          {links.map(({ href, label }) => (
            <Link key={href} href={href} className="hover:underline px-2 py-2">
              {label}
            </Link>
          ))}
        </nav>
        <InstallHint />
        <p className="text-xs"><Copyright /></p>
      </div>
    </footer>
  );
}

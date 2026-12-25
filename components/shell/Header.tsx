'use client';

import { LogOut, Menu, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Button, buttonClass } from '@/components/ui/Button';
import { useMe } from '@/lib/client/queries';
import type { Me } from '@/lib/domain/types';
import { LanguageSelect } from './LanguageSelect';
import { useLogOut } from './Session';

interface NavLink {
  href: string;
  label: string;
}

/** `landing` lies over the dark first screen of the landing page. */
export function Header({ landing }: { landing: boolean }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const account = useMe();
  const { me } = account;
  const scrolled = useScrolled();
  const links = useLinks(landing, me);
  // The menu belongs to the page it was opened on, so going to another one closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = () => setOpenOn(null);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header
      className={`site-header ${landing ? 'on-dark' : ''}`}
      data-scrolled={scrolled}
      data-open={open}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        close();
        toggle.current?.focus();
      }}
      onBlur={(event) => {
        // The menu covers the page, so it must not stay when the focus moves on.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Logo landing={landing} />
        <nav aria-label={t('main')} className="site-bar hidden xl:flex items-center gap-1 whitespace-nowrap">
          <Links links={links} pathname={pathname} />
        </nav>
        <div className="site-bar hidden xl:flex items-center gap-3 min-h-11 whitespace-nowrap">
          <LanguageSelect />
          <Account {...account} />
        </div>
        <button
          ref={toggle}
          type="button"
          className="icon-button xl:hidden"
          style={{ color: 'var(--link)' }}
          aria-label={open ? t('closeMenu') : t('menu')}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          {open ? <X className="w-5 h-5" aria-hidden /> : <Menu className="w-5 h-5" aria-hidden />}
        </button>
      </div>
      {open && (
        <nav id="site-menu" aria-label={t('main')} className="site-menu xl:hidden">
          <Links links={links} pathname={pathname} onFollow={close} />
          <div className="mt-4 pt-4 border-t border-[var(--border)] flex flex-col gap-3">
            <LanguageSelect />
            <Account {...account} onFollow={close} />
          </div>
        </nav>
      )}
    </header>
  );
}

function Logo({ landing }: { landing: boolean }) {
  const t = useTranslations('site');
  return (
    <Link href="/" className="flex items-center gap-2">
      {!landing && (
        <span
          aria-hidden
          className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black bg-[var(--deep-forest)] text-[var(--warm-ivory)]"
        >
          {t('initials')}
        </span>
      )}
      <span
        className="font-display text-xl font-bold tracking-tight"
        style={{ color: landing ? 'var(--warm-ivory)' : 'var(--deep-forest)' }}
      >
        {t('name')}
      </span>
    </Link>
  );
}

function useLinks(landing: boolean, me: Me | null | undefined): NavLink[] {
  const t = useTranslations('nav');
  if (landing) {
    return [
      { href: '#explore', label: t('destinations') },
      { href: '#journey', label: t('journey') },
      ...(me ? [{ href: '/dashboard', label: t('dashboard') }] : []),
    ];
  }
  return [
    { href: '/explore', label: t('explore') },
    { href: '/itineraries', label: t('itineraries') },
    ...(me
      ? [
          { href: '/dashboard', label: t('dashboard') },
          { href: '/trips', label: t('trips') },
          { href: '/profile', label: t('profile') },
        ]
      : []),
    ...(me?.role === 'admin' ? [{ href: '/admin', label: t('admin') }] : []),
  ];
}

function Links({ links, pathname, onFollow }: { links: NavLink[]; pathname: string; onFollow?(): void }) {
  return links.map(({ href, label }) => (
    <Link
      key={href}
      href={href}
      className="site-link"
      aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}
      onClick={onFollow}
    >
      {label}
    </Link>
  ));
}

/** Nothing until it is known whether someone is logged in, so that the wrong buttons never flash up. */
function Account({ me, error, retry, onFollow }: ReturnType<typeof useMe> & { onFollow?(): void }) {
  const t = useTranslations();
  const { logOut, busy } = useLogOut();
  if (error) {
    return (
      <>
        <p role="alert" className="text-sm text-[var(--link)]">
          {t('nav.accountFailed')}
        </p>
        <Button variant="outline" onClick={retry}>
          {t('ui.retry')}
        </Button>
      </>
    );
  }
  if (me === undefined) return null;
  if (me === null) {
    return (
      <>
        <Link href="/login" className="site-link justify-center" onClick={onFollow}>
          {t('nav.logIn')}
        </Link>
        <Link href="/signup" className={buttonClass('primary')} onClick={onFollow}>
          {t('nav.signUp')}
        </Link>
      </>
    );
  }
  return (
    <>
      <Link href="/trips/new" className={buttonClass('primary')} onClick={onFollow}>
        <Plus className="w-4 h-4" aria-hidden />
        {t('nav.newTrip')}
      </Link>
      <Link href="/profile" className="hidden xl:block">
        <Avatar name={me.name} photoUrl={me.photoUrl} />
        <span className="sr-only">{t('nav.profileOf', { name: me.name })}</span>
      </Link>
      <Button variant="outline" busy={busy} onClick={logOut}>
        <LogOut className="w-4 h-4" aria-hidden />
        {busy ? t('nav.loggingOut') : t('nav.logOut')}
      </Button>
    </>
  );
}

function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return scrolled;
}

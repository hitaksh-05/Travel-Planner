'use client';

import { ArrowRight, Binoculars, Landmark, Mountain, ShoppingBag, Sparkles, Utensils, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { SaveButton } from '@/components/catalogue/SaveButton';
import { DialogStatus } from '@/components/ui/Status';
import { useFormats } from '@/lib/client/useFormats';
import { ACTIVITIES } from '@/lib/data/activities';
import { tripLink } from '@/lib/domain/tripLinks';
import { chosen } from './chosen';
import type { LandingCity } from './data';
import { prefersLessMotion } from './motion';
import { Photo } from './Photo';
import { CityCard } from './Popular';

export interface DetailProps {
  city: LandingCity;
  /** The photo on the card that was pressed, which flies to the large one. */
  from?: HTMLElement | null;
  others: LandingCity[];
  onChoose(key: string): void;
  onClose(): void;
}

const ICONS: Record<string, LucideIcon> = {
  sightseeing: Binoculars, culture: Landmark, food: Utensils, adventure: Mountain, shopping: ShoppingBag,
};

/** A copy of the card's photo travels to where the large one is, which then takes its place. */
function fly(from: HTMLElement, to: HTMLElement, dialog: HTMLElement): () => void {
  const [start, end] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
  if (!from.animate || !start.width || !end.width) return () => {};
  const copy = from.cloneNode(true) as HTMLElement;
  const painted = from.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, i) => canvas.getContext('2d')?.drawImage(painted[i], 0, 0));
  copy.classList.add('city-flight');
  dialog.append(copy);
  to.style.visibility = 'hidden';
  const land = () => {
    to.style.visibility = '';
    copy.remove();
  };
  const box = ({ left, top, width, height }: DOMRect) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  copy
    .animate([{ ...box(start), borderRadius: '12px' }, { ...box(end), borderRadius: '10px' }], {
      duration: 900,
      easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      fill: 'forwards',
    })
    .finished.then(land, land);
  return land;
}

/** A page over the page about one city. */
export function CityDetail({ city, from, others, onChoose, onClose }: DetailProps) {
  const t = useTranslations('landing.city');
  const hero = useTranslations('landing.search');
  const nav = useTranslations('nav');
  const ui = useTranslations('ui');
  const locale = useLocale();
  const { formatRupees, countryName: nameOfCountry } = useFormats();
  const dialog = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const { key, name, imageUrl, description, dailyCostInr, countryCode } = city;
  const countryName = nameOfCountry(countryCode, city.countryName);
  const activities = ACTIVITIES.filter(({ cityKey }) => cityKey === key).slice(0, 6);
  const { dates } = chosen;
  const day = (value: string) =>
    value
      ? new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
      : hero('add');

  // Before the flight below, which opens the window and so moves the focus into it.
  useLayoutEffect(() => {
    const element = dialog.current!;
    const before = document.activeElement;
    if (!element.open) element.showModal();
    return () => {
      element.close();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  // Only for the card that was pressed, not for a city chosen inside.
  useLayoutEffect(() => {
    if (!from || prefersLessMotion()) return;
    const element = dialog.current!;
    return fly(from, main.current!, element);
  }, [from]);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownKey = useRef(key);
  useEffect(() => {
    // Newer browsers give a promise, which an effect must not return.
    dialog.current!.scrollTo?.({ top: 0 });
    // The pressed button is gone with the city that was shown.
    if (shownKey.current !== key) heading.current!.focus({ preventScroll: true });
    shownKey.current = key;
  }, [key]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="city-detail-name"
      className="city-detail"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Chromium closes it on a second Escape, whatever `onCancel` does.
      onClose={({ currentTarget }) => !currentTarget.open && currentTarget.isConnected && onClose()}
    >
      <div className="detail-band">
        <nav aria-label={t('crumbs')} className="detail-crumbs">
          <button type="button" onClick={onClose}>{nav('home')}</button>
          <span aria-hidden className="detail-sep" />
          <Link href="/explore">{nav('explore')}</Link>
          <span aria-hidden className="detail-sep" />
          <span aria-current="page">{name}, {countryName}</span>
        </nav>
        <button type="button" className="detail-close" aria-label={ui('close')} onClick={onClose}>
          <X className="w-5 h-5" aria-hidden />
        </button>
      </div>
      <div className="detail-columns">
        <div className="detail-picture">
          <div ref={main} className="detail-main">
            <Photo key={key} cityKey={key} src={imageUrl} eager />
          </div>
          <SaveButton kind="city" itemKey={key} name={name} heart />
        </div>
        <div key={key} className="detail-text">
          <h2 ref={heading} tabIndex={-1} id="city-detail-name" className="font-display">{name}</h2>
          <p className="text-[var(--muted)]">{countryName}</p>
          <p className="leading-relaxed" lang="en">{description}</p>
          <div className="detail-plan">
            <p className="detail-price">{t('daily', { amount: formatRupees(dailyCostInr) })}</p>
            <p className="text-sm text-[var(--muted)]">{t('estimate')}</p>
            <dl className="detail-dates">
              <div><dt>{hero('start')}</dt><dd>{day(dates.start)}</dd></div>
              <div><dt>{hero('end')}</dt><dd>{day(dates.end)}</dd></div>
            </dl>
            <Link href={tripLink({ city: key, ...dates, budget: '' })} className="detail-go">
              {t('plan')}
              <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
          <div>
            <h3 className="font-display text-2xl mb-3">{t('activities')}</h3>
            {activities.length === 0 ? (
              <p className="text-[var(--muted)]">{t('none')}</p>
            ) : (
              <ul className="detail-activities">
                {activities.map((activity) => {
                  const Icon = ICONS[activity.category] ?? Sparkles;
                  return (
                    <li key={activity.key}>
                      <Icon className="w-6 h-6" strokeWidth={1.25} aria-hidden />
                      <span lang="en" className="font-semibold break-words">{activity.name}</span>
                      <span className="text-[var(--muted)]">
                        {activity.costInr === null ? t('unknown') : activity.costInr === 0 ? t('free') : t('price', { amount: formatRupees(activity.costInr) })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
      <div className="detail-others">
        <h3 className="font-display">{t('others')}</h3>
        <ul>
          {others.map((other) => (
            <li key={other.key}>
              <CityCard city={other} onOpen={onChoose} />
            </li>
          ))}
        </ul>
      </div>
      <DialogStatus />
    </dialog>
  );
}

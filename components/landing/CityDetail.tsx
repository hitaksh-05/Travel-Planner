'use client';

import { ArrowRight, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { SaveButton } from '@/components/catalogue/SaveButton';
import { buttonClass } from '@/components/ui/Button';
import { DialogStatus } from '@/components/ui/Status';
import { useFormats } from '@/lib/client/useFormats';
import { ACTIVITIES } from '@/lib/data/activities';
import type { LandingCity } from './data';
import { Photo } from './Photo';

export interface DetailProps {
  city: LandingCity;
  others: LandingCity[];
  onChoose(key: string): void;
  onClose(): void;
}

/** A window over the whole page about one city. */
export function CityDetail({ city, others, onChoose, onClose }: DetailProps) {
  const t = useTranslations('landing.city');
  const ui = useTranslations('ui');
  const { formatRupees, countryName } = useFormats();
  const dialog = useRef<HTMLDialogElement>(null);
  const { key, name, imageUrl, description, dailyCostInr, countryCode } = city;
  const activities = ACTIVITIES.filter(({ cityKey }) => cityKey === key).slice(0, 6);

  useEffect(() => {
    const element = dialog.current!;
    const before = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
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
      <div className="city-detail-top on-dark">
        <Photo key={key} cityKey={key} src={imageUrl} className="city-detail-photo" eager />
        <button type="button" className="city-detail-close" aria-label={ui('close')} onClick={onClose}>
          <X className="w-5 h-5" aria-hidden />
        </button>
        <div className="city-detail-name">
          <h2 ref={heading} tabIndex={-1} id="city-detail-name" className="font-display text-5xl sm:text-7xl">{name}</h2>
          <p className="text-lg">{countryName(countryCode, city.countryName)}</p>
        </div>
      </div>
      <div key={key} className="max-w-5xl mx-auto px-5 py-10 grid md:grid-cols-[1.2fr_1fr] gap-10 animate-fade-up">
        <div className="space-y-6">
          <p className="text-lg leading-relaxed" lang="en">{description}</p>
          <div className="panel relative">
            <p className="font-display text-3xl">{t('daily', { amount: formatRupees(dailyCostInr) })}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">{t('estimate')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/trips/new?city=${encodeURIComponent(key)}`} className={buttonClass('primary')}>
              {t('plan')}
              <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
            <span className="relative w-11 h-11 [&>button]:top-0 [&>button]:right-0">
              <SaveButton kind="city" itemKey={key} name={name} />
            </span>
          </div>
        </div>
        <div>
          <h3 className="font-display text-2xl mb-3">{t('activities')}</h3>
          {activities.length === 0 ? (
            <p className="text-[var(--muted)]">{t('none')}</p>
          ) : (
            <ul className="space-y-2">
              {activities.map((activity) => (
                <li key={activity.key} className="flex justify-between gap-3 rounded-2xl bg-white px-4 py-3 border border-[var(--border-subtle)]">
                  <span lang="en" className="font-semibold min-w-0 break-words">{activity.name}</span>
                  <span className="text-sm text-[var(--muted)] whitespace-nowrap">
                    {activity.costInr === null ? t('unknown') : activity.costInr === 0 ? t('free') : t('price', { amount: formatRupees(activity.costInr) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-5 pb-12">
        <h3 className="font-display text-2xl mb-4">{t('others')}</h3>
        <ul className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {others.map((other) => (
            <li key={other.key}>
              <button type="button" className="city-detail-other" onClick={() => onChoose(other.key)}>
                <Photo cityKey={other.key} src={other.imageUrl} />
                <span>{other.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <DialogStatus />
    </dialog>
  );
}

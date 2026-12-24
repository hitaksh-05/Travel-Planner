import { useTranslations } from 'next-intl';

/** Beside a total, which leaves these activities out and so is too low. */
export function UnpricedNote({ count }: { count: number }) {
  const t = useTranslations('trip.budget');
  return count > 0 && <p>{t('unpriced', { count })}</p>;
}

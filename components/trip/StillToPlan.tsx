import { useTranslations } from 'next-intl';

/** At the end of the route. Nothing when every night has a city. */
export function StillToPlan({ nights }: { nights: number }) {
  const t = useTranslations('trip');
  if (nights <= 0) return null;
  return (
    <p className="px-4 py-3 rounded-xl text-sm font-semibold border-2 border-dashed border-[var(--border)] text-[var(--text-secondary)]">
      {t('stillToPlan', { count: nights })}
    </p>
  );
}

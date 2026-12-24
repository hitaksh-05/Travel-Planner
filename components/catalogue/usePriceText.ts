import { useTranslations } from 'next-intl';
import { formatRupees } from '@/lib/client/format';

/** Words for a price of the catalogue, which is per person. Null is unknown. */
export function usePriceText(): (costInr: number | null) => string {
  const t = useTranslations('cityCard');
  return (costInr) => {
    if (costInr === null) return t('priceUnknown');
    return costInr === 0 ? t('free') : t('price', { amount: formatRupees(costInr) });
  };
}

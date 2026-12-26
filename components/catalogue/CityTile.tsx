import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useFormats } from '@/lib/client/useFormats';
import type { City } from '@/lib/domain/types';
import { Cover } from './Cover';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { PhotoCredit } from './PhotoCredit';
import { SaveButton } from './SaveButton';

/** A small picture of a city that leads to a new trip there. */
export function CityTile({ city }: { city: City }) {
  const whereIs = useWhereIs();
  const { formatRupees } = useFormats();
  const t = useTranslations('cityCard');
  return (
    <article className="photo-card relative rounded-2xl overflow-hidden" data-tilt>
      <Cover src={city.imageUrl} city={city.key} className="h-60">
        <div className="absolute bottom-4 inset-x-4 text-xs text-[var(--blush)]">
          <h3 className="font-display text-xl font-bold text-[var(--paper)]">
            {/* The link covers the whole tile, the button lies on top of it. */}
            <Link
              href={`/trips/new?city=${encodeURIComponent(city.key)}`}
              aria-label={t('planTo', { name: city.name })}
              className="after:absolute after:-inset-x-4 after:-bottom-4 after:h-60"
            >
              {city.name}
            </Link>
          </h3>
          <p>{whereIs(city)}</p>
          {city.description && <p className="mt-1 line-clamp-1 text-[var(--night-text)]">{city.description}</p>}
          <p className="mt-1 font-semibold">{t('daily', { amount: formatRupees(city.dailyCostInr) })}</p>
          {/* Above the link that covers the tile. */}
          <PhotoCredit of={city} className="relative mt-1 text-[var(--blush)]" />
        </div>
      </Cover>
      <SaveButton kind="city" itemKey={city.key} name={city.name} />
    </article>
  );
}

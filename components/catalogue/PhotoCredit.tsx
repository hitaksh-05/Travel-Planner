import { useTranslations } from 'next-intl';
import type { City } from '@/lib/domain/types';

/** Of pictures from Wikimedia: the page that has the author, the licence and the original. */
function sourceOf(imageUrl: string): string | undefined {
  const file = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?#]+)/.exec(imageUrl)?.[1];
  return file && `https://commons.wikimedia.org/wiki/File:${file}`;
}

/** Who made a picture and under which licence, for those that need it. It has to be wherever the picture is. */
export function PhotoCredit({ of, className = 'text-[var(--text-muted)]' }: {
  of: Partial<Pick<City, 'imageUrl' | 'imageCredit'>> | null | undefined;
  className?: string;
}) {
  const t = useTranslations('ui');
  if (!of?.imageUrl || !of.imageCredit) return null;
  const source = sourceOf(of.imageUrl);
  const text = t('photo', { credit: of.imageCredit });
  return (
    <p className={`text-xs break-words ${className}`}>
      {source ? (
        <a href={source} target="_blank" rel="noopener" className="underline">
          {text}
        </a>
      ) : (
        text
      )}
    </p>
  );
}

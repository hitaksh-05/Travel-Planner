import type { ReactNode } from 'react';
import { Painting } from '@/components/landing/Painting';
import { sceneOf } from '@/components/landing/paint/names';
import { Picture } from '@/components/ui/Picture';

/**
 * The picture at the top of a card, darkened so that `children` can be read on it.
 * Behind it, and instead of it where there is none, the painting of `city`.
 * Decoration: the card has the name.
 */
export function Cover({ src, city = 'goa', className = 'h-56', children }: { src: string | null; city?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={`cover on-dark relative overflow-hidden sky-${sceneOf(city)} ${className}`}>
      <Painting cityKey={city} />
      <Picture src={src} alt="" className="absolute inset-0 w-full h-full" />
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(to top, rgba(36,24,34,0.95) 12%, rgba(36,24,34,0.78) 45%, rgba(36,24,34,0.05))' }}
      />
      {children}
    </div>
  );
}

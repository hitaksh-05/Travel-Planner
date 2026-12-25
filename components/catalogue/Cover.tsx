import type { ReactNode } from 'react';
import { Picture } from '@/components/ui/Picture';

/** The picture at the top of a card, darkened so that `children` can be read on it. Decoration: the card has the name. */
export function Cover({ src, className = 'h-56', children }: { src: string | null; className?: string; children?: ReactNode }) {
  return (
    <div className={`on-dark relative overflow-hidden bg-[var(--deep-forest)] ${className}`}>
      <Picture src={src} alt="" className="absolute inset-0 w-full h-full" />
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(to top, rgba(16,38,31,0.94) 25%, rgba(16,38,31,0.1))' }}
      />
      {children}
    </div>
  );
}

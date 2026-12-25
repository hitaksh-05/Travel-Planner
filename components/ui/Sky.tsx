import type { ReactNode } from 'react';
import { CloudBank, Painting } from '@/components/landing/Painting';
import { sceneOf } from '@/components/landing/paint/names';

/**
 * The head of a page: a painted evening sky of a city with clouds drifting over
 * its foot, the same world as the first screen. `children` are read on it.
 */
export function Sky({ city = 'goa', className = '', children }: { city?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`sky-head on-dark sky-${sceneOf(city)} ${className}`}>
      <Painting cityKey={city} framing="banner" />
      <span aria-hidden className="sky-shade" />
      <CloudBank seed={3} className="sky-clouds" />
      <div className="sky-body">{children}</div>
    </div>
  );
}

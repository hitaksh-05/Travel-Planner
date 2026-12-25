'use client';

import { useState } from 'react';
import { CityArt } from './CityArt';

/** A city's photo over its drawing, which stays if there is none or it cannot be loaded. */
export function Photo({ cityKey, src, className = '', eager = false }: { cityKey: string; src: string | null; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={`photo ${className}`}>
      <CityArt cityKey={cityKey} />
      {src && src !== failed && (
        // eslint-disable-next-line @next/next/no-img-element -- the pictures come from another site
        <img
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
          // It may have failed before this code was running.
          ref={(image) => {
            if (image?.complete && image.naturalWidth === 0 && image.currentSrc) setFailed(src);
          }}
        />
      )}
    </span>
  );
}

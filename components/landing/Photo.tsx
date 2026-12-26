'use client';

import { useState } from 'react';
import { Painting } from './Painting';
import { sceneOf, type Framing } from './paint/names';
import { ownPhoto } from './photos';

interface PhotoProps {
  cityKey: string;
  /** From another site. A photo of the owner's takes its place. */
  src: string | null;
  className?: string;
  eager?: boolean;
  framing?: Framing;
}

/** A city's photo over its painting, which stays if there is none or it cannot be loaded. */
export function Photo({ cityKey, src, className = '', eager = false, framing }: PhotoProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = ownPhoto('cities', cityKey) ?? src;
  return (
    <span className={`photo sky-${sceneOf(cityKey)} ${className}`}>
      <Painting cityKey={cityKey} framing={framing} />
      {shown && shown !== failed && (
        // eslint-disable-next-line @next/next/no-img-element -- the pictures come from another site
        <img
          src={shown}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(shown)}
          // It may have failed before this code was running.
          ref={(image) => {
            if (image?.complete && image.naturalWidth === 0 && image.currentSrc) setFailed(shown);
          }}
        />
      )}
    </span>
  );
}

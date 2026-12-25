'use client';

import { ImageOff } from 'lucide-react';
import { useState } from 'react';

interface PictureProps {
  /** From any https site. Null gives the placeholder. */
  src: string | null;
  /** Empty for a picture that only decorates. */
  alt: string;
  /** Give it a size here. The placeholder gets the same one. */
  className?: string;
  /** Load at once: for what is visible when the page opens. */
  eager?: boolean;
}

/** A picture, or a plain area of the same size when there is none or it cannot be loaded. */
export function Picture({ src, alt, className = '', eager = false }: PictureProps) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || src === failed) {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        className={`picture-missing ${className}`}
      >
        <ImageOff className="w-6 h-6" aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pictures come from any site, which next/image refuses
    <img
      src={src}
      alt={alt}
      className={`object-cover ${className}`}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      // It may have failed before this code was running.
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0 && image.currentSrc) setFailed(src);
      }}
    />
  );
}

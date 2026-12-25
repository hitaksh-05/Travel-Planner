'use client';

import { useState } from 'react';

/** A person's photo, or their initials. Decoration only: put the name beside it or on the link around it. */
export function Avatar({ name, photoUrl, className = 'w-8 h-8 text-xs' }: { name: string; photoUrl: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (photoUrl && photoUrl !== failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- photos come from any site, which next/image refuses
      <img
        src={photoUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={`avatar object-cover ${className}`}
        onError={() => setFailed(photoUrl)}
      />
    );
  }
  return (
    <span aria-hidden className={`avatar ${className}`}>
      {initials(name)}
    </span>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // By code point, so that no character is cut in half.
  return ends.map((word) => [...word][0] ?? '').join('').toUpperCase();
}

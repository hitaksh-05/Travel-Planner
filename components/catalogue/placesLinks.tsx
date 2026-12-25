import type { ReactNode } from 'react';
import type { Activity } from '@/lib/domain/types';

// Apart from `PlacesNote`, because the page of a shared trip is made on the server, without its hooks.

const link = (href: string) =>
  function CreditLink(text: ReactNode) {
    return (
      <a href={href} target="_blank" rel="noopener" className="underline">
        {text}
      </a>
    );
  };

/** For the text `places.credit`. */
export const PLACES_LINKS = { geoapify: link('https://www.geoapify.com/'), osm: link('https://www.openstreetmap.org/copyright') };

/** Places from Geoapify have to be credited wherever they are shown, and so does OpenStreetMap, which has the data. */
export const needCredit = (list: Pick<Activity, 'source'>[]): boolean => list.some(({ source }) => source === 'geoapify');

/**
 * Searches on other sites. Nothing is booked or priced here. Only town names,
 * dates and the number of travellers go into an address, nothing about a person.
 */
import type { DateStr } from './dates';
import type { TravelMode } from './travel';

/** Ids of the site's affiliate accounts, where it has any. */
export interface Partners {
  booking?: string;
  getYourGuide?: string;
}

export interface Town {
  name: string;
  countryName: string;
}

export interface OutsideLink {
  /** Its name, to be shown with the link. */
  site: string;
  url: string;
}

/** Booking.com takes no more adults in one search. */
const MAX_GUESTS = 30;

const named = ({ name, countryName }: Town) => [name, countryName].filter(Boolean).join(', ');
const address = (base: string, query: Record<string, string>) => `${base}?${new URLSearchParams(query)}`;

export function stayLink(
  town: Town,
  { checkIn, checkOut, travellers }: { checkIn: DateStr; checkOut: DateStr; travellers: number },
  { booking }: Partners = {},
): OutsideLink {
  return {
    site: 'Booking.com',
    url: address('https://www.booking.com/searchresults.html', {
      ss: named(town),
      checkin: checkIn,
      checkout: checkOut,
      group_adults: String(Math.min(travellers, MAX_GUESTS)),
      no_rooms: '1',
      ...(booking && { aid: booking }),
    }),
  };
}

export function ticketsLink(town: Town, { getYourGuide }: Partners = {}): OutsideLink {
  return {
    site: 'GetYourGuide',
    url: address('https://www.getyourguide.com/s/', { q: named(town), ...(getYourGuide && { partner_id: getYourGuide }) }),
  };
}

/** One part of a path: no slash and no dots that would move up, whatever the name. */
function segment(name: string): string {
  const safe = name.toWellFormed().replaceAll('/', ' ');
  return encodeURIComponent(/^\.*$/.test(safe) ? '-' : safe);
}

/** Only the search for flights takes a date. */
export function travelLink(mode: TravelMode, from: Town, to: Town, date: DateStr): OutsideLink {
  if (mode === 'flight') {
    const q = `Flights from ${named(from)} to ${named(to)} on ${date}`;
    return { site: 'Google Flights', url: address('https://www.google.com/travel/flights', { q }) };
  }
  if (mode === 'car') {
    const query = { api: '1', origin: named(from), destination: named(to), travelmode: 'driving' };
    return { site: 'Google Maps', url: address('https://www.google.com/maps/dir/', query) };
  }
  return { site: 'Rome2rio', url: `https://www.rome2rio.com/map/${segment(from.name)}/${segment(to.name)}` };
}

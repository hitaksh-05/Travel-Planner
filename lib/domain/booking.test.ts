import { describe, expect, it } from 'vitest';
import { stayLink, ticketsLink, travelLink } from './booking';

const rome = { name: 'Rome', countryName: 'Italy' };
const paris = { name: 'Paris', countryName: 'France' };
const stay = { checkIn: '2027-03-04', checkOut: '2027-03-08', travellers: 2 };
const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe('a place to stay', () => {
  it('asks Booking.com for the town, the dates and the travellers, and nothing else', () => {
    const { site, url } = stayLink(rome, stay);
    expect(site).toBe('Booking.com');
    expect(url.split('?')[0]).toBe('https://www.booking.com/searchresults.html');
    expect(params(url)).toEqual({ ss: 'Rome, Italy', checkin: '2027-03-04', checkout: '2027-03-08', group_adults: '2', no_rooms: '1' });
  });

  it('adds the partner id only when there is one', () => {
    expect(params(stayLink(rome, stay, { booking: '12345' }).url).aid).toBe('12345');
    expect(params(stayLink(rome, stay, { getYourGuide: 'X' }).url)).not.toHaveProperty('aid');
  });

  it('asks for no more people than the site takes', () => {
    expect(params(stayLink(rome, { ...stay, travellers: 80 }).url).group_adults).toBe('30');
  });
});

describe('tickets and tours', () => {
  it('asks GetYourGuide for the town', () => {
    const { site, url } = ticketsLink(rome);
    expect(site).toBe('GetYourGuide');
    expect(url.split('?')[0]).toBe('https://www.getyourguide.com/s/');
    expect(params(url)).toEqual({ q: 'Rome, Italy' });
    expect(params(ticketsLink(rome, { getYourGuide: 'AB1' }).url)).toEqual({ q: 'Rome, Italy', partner_id: 'AB1' });
  });
});

describe('travel', () => {
  it('asks Google Flights about flights on the day', () => {
    const { site, url } = travelLink('flight', paris, rome, '2027-03-04');
    expect(site).toBe('Google Flights');
    expect(url.split('?')[0]).toBe('https://www.google.com/travel/flights');
    expect(params(url)).toEqual({ q: 'Flights from Paris, France to Rome, Italy on 2027-03-04' });
  });

  it('shows the drive on Google Maps', () => {
    const { site, url } = travelLink('car', paris, rome, '2027-03-04');
    expect(site).toBe('Google Maps');
    expect(url.split('?')[0]).toBe('https://www.google.com/maps/dir/');
    expect(params(url)).toEqual({ api: '1', origin: 'Paris, France', destination: 'Rome, Italy', travelmode: 'driving' });
  });

  it.each(['train', 'bus', 'ferry', 'other'] as const)('looks for a %s on Rome2rio', (mode) => {
    expect(travelLink(mode, paris, rome, '2027-03-04')).toEqual({ site: 'Rome2rio', url: 'https://www.rome2rio.com/map/Paris/Rome' });
  });
});

describe('names in any script', () => {
  it.each(['Zürich', 'Ήράκλειο', 'القاهرة', '京都', 'अहमदाबाद', "L'Aquila", 'A & B #1?', 'x=y+z'])('keeps %s whole', (name) => {
    const town = { name, countryName: 'Land' };
    expect(params(stayLink(town, stay).url).ss).toBe(`${name}, Land`);
    expect(params(ticketsLink(town).url).q).toBe(`${name}, Land`);
    const path = new URL(travelLink('bus', town, town, '2027-03-04').url).pathname.split('/');
    expect(path).toHaveLength(4);
    expect(decodeURIComponent(path[2])).toBe(name);
  });

  it('cannot leave its place in the address', () => {
    const odd = (name: string) => new URL(travelLink('bus', { name, countryName: '' }, rome, '2027-03-04').url).pathname;
    expect(odd('Biel/Bienne')).toBe('/map/Biel%20Bienne/Rome');
    expect(odd('..')).toBe('/map/-/Rome');
    // Half of a character, which no address can hold.
    expect(odd('a\ud800')).toBe('/map/a%EF%BF%BD/Rome');
  });

  it('leaves out a country that is not known', () => {
    expect(params(ticketsLink({ name: 'Rome', countryName: '' }).url).q).toBe('Rome');
  });
});

/** The dots on the globe. */
export const PLACES = [
  { name: 'Paris', lat: 48.86, lng: 2.35 },
  { name: 'Tokyo', lat: 35.69, lng: 139.69 },
  { name: 'Rome', lat: 41.9, lng: 12.5 },
  { name: 'Bali', lat: -8.34, lng: 115.09 },
  { name: 'New York', lat: 40.71, lng: -74.01 },
  { name: 'Barcelona', lat: 41.39, lng: 2.16 },
  { name: 'Cape Town', lat: -33.93, lng: 18.42 },
  { name: 'Kyoto', lat: 35.01, lng: 135.77 },
] as const;
export type Place = (typeof PLACES)[number];

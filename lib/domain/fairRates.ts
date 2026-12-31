import type { CostLevel } from './types';

/*
 * Every number behind the estimates of group planning. All are rough guesses made
 * by hand, in Indian rupees per person, to be corrected. Screens call the results
 * estimates and link to real fares.
 */

/** One way, per kilometre of straight line, by train or bus in a country of the cheapest level. */
export const GROUND_PER_KM = [
  { upToKm: 300, low: 1.2, high: 2.2 },
  { upToKm: 900, low: 1, high: 2 },
  { upToKm: Infinity, low: 0.9, high: 2.5 },
];
/** How many times dearer ground travel is where the trip starts. */
export const GROUND_LEVEL: Record<CostLevel, number> = { budget: 1, moderate: 2.5, luxury: 5 };
/** Getting to and from stations, there and back, before the level. */
export const LOCAL_TRANSFER = { low: 100, high: 300 };
/** A return flight to another country: a base fare, and then per kilometre of straight line each way. */
export const FLIGHT = { base: { low: 10_000, high: 18_000 }, perKm: { low: 2.5, high: 6 } };
/**
 * Regions that the straight line makes look near: islands, and places far from
 * any railway. A journey in or out of one is priced as a flight. Each inner list
 * is joined by land. Names are those of the town data. Islands that share a
 * region with the mainland are not known here.
 */
export const APART_BY_LAND: Record<string, string[][]> = {
  AU: [['Tasmania']],
  CN: [['Hainan']],
  ES: [['Canary Islands'], ['Balearic Islands']],
  FR: [['Corsica']],
  GB: [['Northern Ireland']],
  GR: [['Crete'], ['North Aegean'], ['South Aegean'], ['Ionian Islands']],
  ID: [
    ['Aceh', 'North Sumatra', 'West Sumatra', 'Riau', 'Jambi', 'South Sumatra', 'Bengkulu', 'Lampung'],
    ['Banten', 'Jakarta', 'West Java', 'Central Java', 'Yogyakarta', 'East Java'],
    ['West Kalimantan', 'Central Kalimantan', 'South Kalimantan', 'East Kalimantan', 'North Kalimantan'],
    ['North Sulawesi', 'Gorontalo', 'Central Sulawesi', 'West Sulawesi', 'South Sulawesi', 'Southeast Sulawesi'],
    ['Papua', 'West Papua', 'Southwest Papua', 'Central Papua', 'Highland Papua', 'South Papua'],
    ['Bali'], ['West Nusa Tenggara'], ['East Nusa Tenggara'], ['Maluku'], ['North Maluku'], ['Riau Islands'], ['Bangka–Belitung Islands'],
  ],
  IN: [['Andaman and Nicobar'], ['Lakshadweep'], ['Ladakh']],
  IT: [['Sardinia'], ['Sicily']],
  JP: [['Hokkaido'], ['Okinawa']],
  MY: [['Sabah', 'Sarawak', 'Labuan']],
  PH: [
    ['National Capital Region', 'Calabarzon', 'Central Luzon', 'Ilocos', 'Cagayan Valley', 'Cordillera', 'Bicol Region'],
    ['Davao Region', 'Caraga', 'Northern Mindanao', 'Soccsksargen', 'Zamboanga Peninsula', 'Autonomous Region in Muslim Mindanao'],
    ['Western Visayas'], ['Central Visayas'], ['Eastern Visayas'], ['Mimaropa'],
  ],
  PT: [['Azores'], ['Madeira']],
  TZ: [['Zanzibar Central/South', 'Zanzibar North', 'Zanzibar Urban/West'], ['Pemba North', 'Pemba South']],
  US: [['Hawaii'], ['Alaska']],
};
/** A return flight within a country: a base fare, and then per kilometre of straight line each way. */
export const DOMESTIC_FLIGHT = { base: { low: 6_000, high: 12_000 }, perKm: { low: 1, high: 2.5 } };
/** How many times dearer such a flight is where the trip starts. */
export const FLIGHT_LEVEL: Record<CostLevel, number> = { budget: 1, moderate: 1.5, luxury: 2.5 };
/** Regions where roads wind through mountains, so travel by land costs more than the straight line says. */
export const MOUNTAINS: Record<string, string[]> = {
  CN: ['Qinghai', 'Tibet'],
  IN: ['Arunachal Pradesh', 'Himachal Pradesh', 'Jammu and Kashmir', 'Ladakh', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Sikkim', 'Uttarakhand'],
};
export const MOUNTAIN_GROUND = { low: 1.3, high: 1.8 };

/** Parts of a town's daily cost: friends share rooms, so most spend less than someone alone. */
export const DAILY_PART = { low: 0.35, high: 0.6 };
/** The farthest worth going, in km, by days: more would be mostly travel. Longer trips go anywhere. */
export const REACH_KM_BY_DAYS: Record<number, number> = { 1: 200, 2: 450, 3: 800, 4: 1_200, 5: 1_800 };
/** Nearer than this is the starting town itself. */
export const MIN_KM = 30;
/** Two suggestions are at least this far apart. */
export const APART_KM = 40;
/**
 * The steps of the ceiling: round numbers, lowered by a twentieth so that the
 * ceiling is not a number that people type. Repeated for each power of ten.
 */
export const CEILING_STEPS = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
export const CEILING_LOWERED = 0.95;

/**
 * Ordinary bus fares in rupees per km of road, plain and hill, as published by
 * Uttarakhand Transport Corporation for the states it runs in
 * (https://utconline.uk.gov.in/Fare.aspx, read December 2026; some may be old).
 */
export const BUS_FARES: Record<string, { plain: number; hill: number }> = {
  Haryana: { plain: 1, hill: 1 },
  'Himachal Pradesh': { plain: 1.6, hill: 2.5 },
  'Jammu and Kashmir': { plain: 0.94, hill: 1.33 },
  Punjab: { plain: 1.45, hill: 1.45 },
  Rajasthan: { plain: 0.95, hill: 0.95 },
  'Uttar Pradesh': { plain: 1.3, hill: 1.68 },
  Uttarakhand: { plain: 1.536, hill: 2.196 },
};
/** The middle of the above, for other states. In the hills, of those that charge more there. */
export const TYPICAL_BUS_FARE = { plain: 1.3, hill: 1.94 };
/** How much longer the road is than the straight line. Our own estimate. */
export const ROAD_PER_STRAIGHT = { plain: { low: 1.2, high: 1.4 }, hill: { low: 1.5, high: 1.8 } };
/** At the dearer end: a better bus, or a train. Our own estimate. */
export const COMFORT = { low: 1, high: 1.5 };

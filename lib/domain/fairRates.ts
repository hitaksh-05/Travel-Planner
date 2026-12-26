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

import { describe, expect, it } from 'vitest';
import { PLACES } from './globePlaces';
import { landDots, onLand } from './land';

describe('the globe’s rough outline of the land', () => {
  it.each(PLACES)('has $name on land', ({ lat, lng }) => expect(onLand(lat, lng)).toBe(true));

  it.each([
    ['the middle of the Atlantic', 30, -40],
    ['the middle of the Pacific', 0, -140],
    ['the Indian Ocean', -30, 80],
    ['the Arctic Ocean', 85, 0],
  ])('has sea in %s', (_, lat, lng) => expect(onLand(lat, lng)).toBe(false));

  it('gives dots enough to see the shapes, and few enough to draw quickly', () => {
    const dots = landDots(3);
    expect(dots.length).toBeGreaterThan(800);
    expect(dots.length).toBeLessThan(3000);
    expect(dots.every(({ lat, lng }) => onLand(lat, lng))).toBe(true);
  });
});

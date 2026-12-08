import { describe, expect, it } from 'vitest';
import { bearingBetween, metresBetween } from '../src/gps/geo-math';
import { loadLegacy } from './legacy';

const legacy = loadLegacy(['bearingBetween', 'metresBetween']);

describe('calculs GPS', () => {
  it('reprennent le mono-fichier', () => {
    const pts = [[48.8566, 2.3522], [48.857, 2.353], [43.2965, 5.3698], [45.764, 4.8357], [-33.86, 151.21]];
    for (const [a, b] of pts) for (const [c, d] of pts) {
      if (a === c && b === d) continue;
      expect(bearingBetween(a, b, c, d)).toBe(legacy.get('bearingBetween')(a, b, c, d));
      expect(metresBetween(a, b, c, d)).toBe(legacy.get('metresBetween')(a, b, c, d));
    }
  });

  it('donnent le nord, l\'est et une distance plausible', () => {
    expect(bearingBetween(48, 2, 48.001, 2)).toBeCloseTo(0, 6);
    expect(bearingBetween(48, 2, 48, 2.001)).toBeCloseTo(90, 1);
    expect(metresBetween(48, 2, 48.001, 2)).toBeCloseTo(111.32, 2);
  });
});

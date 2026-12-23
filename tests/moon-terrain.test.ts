import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { ROAD_CLEAR, ROCKS, craterIn, craterProfile, groundHeight, rocksOf } from '../src/render/gl/scenes/moon-terrain';

describe('plaine de la scène Lune', () => {
  it('reste sous le chemin sur toute sa largeur', () => {
    for (let s = 0; s < 3072; s += 7) for (const lat of [-ROAD_CLEAR, -2, 0, 3, ROAD_CLEAR]) expect(groundHeight(lat, s)).toBeLessThan(0);
  });

  it('tient les cratères et leur rebord hors du chemin', () => {
    let seen = 0;
    for (const f of [0, 1]) for (let i = -8; i < 8; i++) for (let j = 0; j < 90; j++) {
      const c = craterIn(f, i, j);
      if (!c) continue;
      seen++;
      expect(Math.abs(c.lat) - 1.7 * c.r).toBeGreaterThan(ROAD_CLEAR);
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('creuse une cuvette et relève son bord', () => {
    expect(craterProfile(0)).toBeLessThan(-0.3);
    expect(craterProfile(1)).toBeCloseTo(0.1);
    expect(craterProfile(1.7)).toBeCloseTo(0);
  });

  it('pose les rochers à côté du chemin, toujours aux mêmes endroits', () => {
    const rocks = Array.from({ length: 48 }, (_, i) => rocksOf(i)).flat();
    for (const r of rocks) { expect(Math.abs(r.lat) - r.size * 1.3).toBeGreaterThan(ROAD_CLEAR); expect(r.s).toBeLessThan(CHUNK); }
    expect(new Set(rocks.map(r => r.kind)).size).toBe(ROCKS);
    expect(rocksOf(3)).toEqual(rocksOf(3));
  });
});

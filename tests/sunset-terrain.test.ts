import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { ROAD_CLEAR, balesOf, grassOf, groundHeight, mown, plantsOf } from '../src/render/gl/scenes/sunset-terrain';

const chunks = Array.from({ length: 41 }, (_, i) => i - 1);

describe('relief de la scène Coucher de soleil', () => {
  it('ne déborde jamais sur la chaussée', () => {
    for (let s = 0; s < 4000; s += 7) for (let lat = -ROAD_CLEAR; lat <= ROAD_CLEAR; lat += 0.5) {
      expect(groundHeight(lat, s)).toBeLessThan(0);
    }
  });

  it('garde arbres, bottes et herbes hors de la route, dans leur tranche', () => {
    for (const index of chunks) {
      for (const p of plantsOf(index)) {
        expect(Math.abs(p.lat)).toBeGreaterThan(8);
        expect([0, 1, 2, 3, 4, 5]).toContain(p.variant);
      }
      for (const b of balesOf(index)) expect(Math.abs(b.lat)).toBeGreaterThanOrEqual(11);
      for (const g of grassOf(index)) expect(Math.abs(g.lat)).toBeGreaterThan(ROAD_CLEAR);
      for (const o of [...plantsOf(index), ...balesOf(index), ...grassOf(index)]) {
        expect(o.s).toBeGreaterThanOrEqual(0);
        expect(o.s).toBeLessThan(CHUNK);
      }
    }
  });

  it('ne pose les bottes que dans les prés fauchés', () => {
    const bales = chunks.flatMap(i => balesOf(i).map(b => mown(b.lat, i * CHUNK + b.s)));
    expect(bales.length).toBeGreaterThan(20);
    for (const m of bales) expect(m).toBeGreaterThanOrEqual(0.9);
  });

  it('redonne toujours le même paysage au même endroit', () => {
    expect(plantsOf(12)).toEqual(plantsOf(12));
    expect(plantsOf(12)).not.toEqual(plantsOf(13));
  });
});

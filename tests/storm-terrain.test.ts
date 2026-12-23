import { describe, expect, it } from 'vitest';
import { ROAD_CLEAR } from '../src/render/gl/scenes/night-terrain';
import { Variant, glowsOf, grassOf, groundHeight, plantsOf, postsOf } from '../src/render/gl/scenes/storm-terrain';

const chunks = Array.from({ length: 41 }, (_, i) => i - 1);

describe('campagne de la scène Orage', () => {
  it('ne déborde jamais sur la chaussée', () => {
    for (let s = 0; s < 4000; s += 7) for (let lat = -ROAD_CLEAR; lat <= ROAD_CLEAR; lat += 0.5) expect(groundHeight(lat, s)).toBeLessThan(0);
  });

  it('mêle les quatre essences hors de la route, posées sur le sol', () => {
    const seen = new Set<number>();
    for (const i of chunks) {
      for (const p of plantsOf(i)) {
        seen.add(p.variant);
        expect(Math.abs(p.lat)).toBeGreaterThan(7.5);
        expect(Math.abs(p.y - groundHeight(p.lat, i * 64 + p.s))).toBeLessThan(0.5);
      }
      for (const g of grassOf(i)) expect(Math.abs(g.lat)).toBeGreaterThan(ROAD_CLEAR);
    }
    for (const v of Object.values(Variant)) expect(seen).toContain(v);
  });

  it('allume un catadioptre par balise', () => {
    for (const i of chunks) expect(glowsOf(i).length).toBe(postsOf(i).length);
  });
});

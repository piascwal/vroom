import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { CLEAR, EDGE, POST_EVERY, POST_LAT, ROCKS, glowsOf, postsOf, rocksOf, slabsOf } from '../src/render/gl/scenes/space-terrain';

const chunks = Array.from({ length: 60 }, (_, i) => i);

describe('piste de la scène Espace', () => {
  it('garde les astéroïdes loin de la piste, au-dessus comme au-dessous', () => {
    const rocks = chunks.flatMap(rocksOf);
    for (const r of rocks) {
      expect(Math.abs(r.lat) - r.size * 1.3).toBeGreaterThanOrEqual(EDGE + CLEAR - 1e-9);
      expect(r.kind).toBeLessThan(ROCKS);
      expect(r.s).toBeLessThan(CHUNK);
    }
    expect(rocks.some(r => r.y < 0) && rocks.some(r => r.y > 0)).toBe(true);
  });

  it('borde la piste sans trou et allume chaque balise', () => {
    expect(slabsOf().length).toBe(2 * CHUNK / 8);
    expect(3072 % POST_EVERY).toBe(0);
    for (const p of postsOf()) expect(Math.abs(p.lat)).toBe(POST_LAT);
    expect(glowsOf().length).toBe(postsOf().length);
  });
});

import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { ROAD_CLEAR, glowsOf, grassOf, groundHeight, plantsOf, postsOf, studsOf } from '../src/render/gl/scenes/night-terrain';

const chunks = Array.from({ length: 41 }, (_, i) => i - 1);

describe('relief de la scène Nuit', () => {
  it('ne déborde jamais sur la chaussée', () => {
    for (let s = 0; s < 4000; s += 7) for (let lat = -ROAD_CLEAR; lat <= ROAD_CLEAR; lat += 0.5) {
      expect(groundHeight(lat, s)).toBeLessThan(0);
    }
  });

  it('garde arbres et herbes hors de la route', () => {
    for (const index of chunks) {
      for (const p of plantsOf(index)) {
        expect(Math.abs(p.lat)).toBeGreaterThan(7.5);
        expect([0, 1, 2, 3, 4]).toContain(p.variant);
        expect(p.s).toBeGreaterThanOrEqual(0);
        expect(p.s).toBeLessThan(CHUNK);
      }
      for (const g of grassOf(index)) expect(Math.abs(g.lat)).toBeGreaterThan(ROAD_CLEAR);
    }
  });

  it('espace balises et plots régulièrement, sans trou entre deux tranches', () => {
    const at = (of: (i: number) => { s: number }[]): number[] => [...new Set(chunks.flatMap(i => of(i).map(o => i * CHUNK + o.s)))];
    const gaps = (list: number[]): number[] => list.slice(1).map((v, i) => Math.round((v - list[i]) * 1000) / 1000);
    expect(new Set(gaps(at(postsOf)))).toEqual(new Set([50]));
    expect(new Set(gaps(at(studsOf)))).toEqual(new Set([12]));
  });

  it('allume un catadioptre par balise et par plot', () => {
    for (const i of chunks) expect(glowsOf(i).length).toBe(postsOf(i).length + studsOf(i).length);
  });
});

import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { ROAD_CLEAR, groundHeight, rocksOf, treesOf } from '../src/render/gl/scenes/mountain-terrain';

describe('relief de la scène Montagne', () => {
  it('ne déborde jamais sur la chaussée', () => {
    for (let s = 0; s < 4000; s += 7) for (let lat = -ROAD_CLEAR; lat <= ROAD_CLEAR; lat += 0.5) {
      expect(groundHeight(lat, s)).toBeLessThan(0);
    }
  });

  it('plante les sapins et les rochers hors de la route, posés sur le sol', () => {
    for (let index = -1; index < 40; index++) {
      const trees = treesOf(index, 3);
      expect(trees.length).toBeGreaterThan(50);
      for (const t of trees) {
        expect(Math.abs(t.lat)).toBeGreaterThan(6.5);
        expect(t.s).toBeGreaterThanOrEqual(0);
        expect(t.s).toBeLessThan(CHUNK);
        expect(t.y).toBeCloseTo(groundHeight(t.lat, index * CHUNK + t.s) - 0.15, 6);
        expect([0, 1, 2]).toContain(t.variant);
      }
      for (const r of rocksOf(index)) expect(Math.abs(r.lat)).toBeGreaterThanOrEqual(8);
    }
  });

  it('redonne toujours le même paysage au même endroit', () => {
    expect(treesOf(12, 3)).toEqual(treesOf(12, 3));
    expect(treesOf(12, 3)).not.toEqual(treesOf(13, 3));
  });
});

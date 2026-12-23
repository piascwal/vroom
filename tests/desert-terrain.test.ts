import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { POLE_EVERY, ROAD_CLEAR, grassOf, groundHeight, pebblesOf, plantsOf, polesOf, rocksOf } from '../src/render/gl/scenes/desert-terrain';

const chunks = Array.from({ length: 41 }, (_, i) => i - 1);

describe('relief de la scène Désert', () => {
  it('ne déborde jamais sur la chaussée', () => {
    for (let s = 0; s < 4000; s += 7) for (let lat = -ROAD_CLEAR; lat <= ROAD_CLEAR; lat += 0.5) {
      expect(groundHeight(lat, s)).toBeLessThan(0);
    }
  });

  it('garde cactus, rochers et cailloux hors de la route, dans leur tranche', () => {
    for (const index of chunks) {
      for (const p of plantsOf(index)) expect(Math.abs(p.lat)).toBeGreaterThan(6.5);
      for (const r of rocksOf(index)) expect(Math.abs(r.lat) - r.size * 1.4).toBeGreaterThan(ROAD_CLEAR);
      for (const o of [...plantsOf(index), ...rocksOf(index), ...pebblesOf(index), ...grassOf(index)]) {
        expect(Math.abs(o.lat)).toBeGreaterThan(ROAD_CLEAR);
        expect(o.s).toBeGreaterThanOrEqual(0);
        expect(o.s).toBeLessThan(CHUNK);
      }
    }
  });

  it('espace les poteaux de la longueur exacte des fils', () => {
    const at = chunks.flatMap(i => polesOf(i).map(p => i * CHUNK + p.s));
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBe(POLE_EVERY);
  });
});

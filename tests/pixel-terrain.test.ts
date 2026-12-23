import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { ROAD, glowsOf, groundHeight, terrainOf, thingsOf } from '../src/render/gl/scenes/pixel-terrain';

const chunks = Array.from({ length: 40 }, (_, i) => i);

describe('monde en blocs de la scène Pixel World', () => {
  it('monte par blocs entiers, à plat au bord de la route', () => {
    for (let s = 0.5; s < 1000; s += 9) {
      for (let lat = ROAD + 0.5; lat < 300; lat += 7) for (const side of [-1, 1]) {
        const h = groundHeight(side * lat, s);
        expect(Number.isInteger(h) && h >= 0).toBe(true);
        if (lat < 7) expect(h).toBe(0);
      }
      expect(groundHeight(0, s)).toBeLessThan(0);
    }
  });

  it('pose chaque chose sur le sol, sur la grille, hors de la route', () => {
    for (const i of chunks) for (const t of thingsOf(i)) {
      expect(Math.abs(t.lat)).toBeGreaterThanOrEqual(ROAD + 1);
      expect(Math.abs(t.lat % 1)).toBe(0.5);
      expect(t.y).toBe(groundHeight(t.lat, i * CHUNK + t.s));
      if (['oak', 'tall', 'small'].includes(t.kind)) expect(Math.abs(t.lat)).toBeGreaterThan(ROAD + 3);
    }
  });

  it('garde un maillage léger et dans sa tranche', () => {
    for (const i of [0, 7, 23]) {
      const mesh = terrainOf(i);
      expect(mesh.length / 6).toBeLessThan(40000);
      for (let k = 2; k < mesh.length; k += 6) if (mesh[k] < 0 || mesh[k] > CHUNK) throw new Error(`hors tranche : ${mesh[k]}`);
    }
  });

  it('allume chaque torche', () => {
    for (const i of chunks) expect(glowsOf(i).length).toBe(thingsOf(i).filter(t => t.kind === 'torch').length);
  });
});

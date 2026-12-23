import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { PANEL, ROAD_CLEAR, WALL_LAT, boardsOf, groundHeight, marshalsOf, plantsOf, standSide, standsOf, towersOf, tyresOf, wallsOf } from '../src/render/gl/scenes/circuit-terrain';

const chunks = Array.from({ length: 41 }, (_, i) => i - 1);

describe('abords de la scène Circuit', () => {
  it('ne déborde jamais sur la piste', () => {
    for (let s = 0; s < 4000; s += 7) for (let lat = -ROAD_CLEAR; lat <= ROAD_CLEAR; lat += 0.5) {
      expect(groundHeight(lat, s)).toBeLessThan(0);
    }
  });

  it('enchaîne les panneaux du mur sans trou ni recouvrement', () => {
    for (const side of [-1, 1]) {
      const at = chunks.flatMap(i => wallsOf(i).filter(w => w.lat === side * WALL_LAT).map(w => i * CHUNK + w.s));
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBe(PANEL);
    }
  });

  it('garde pneus et panneaux entre la piste et le mur, le reste derrière', () => {
    for (const i of chunks) {
      for (const o of [...tyresOf(i), ...boardsOf(i)]) {
        expect(Math.abs(o.lat) - 0.6).toBeGreaterThan(5.86);
        expect(Math.abs(o.lat)).toBeLessThan(WALL_LAT);
      }
      for (const o of [...marshalsOf(i), ...towersOf(i), ...standsOf(i), ...plantsOf(i)]) expect(Math.abs(o.lat)).toBeGreaterThan(WALL_LAT + 1);
    }
  });

  it('ne plante aucun arbre dans une tribune', () => {
    for (const i of chunks) for (const p of plantsOf(i)) {
      if (Math.sign(p.lat) === standSide(i)) expect(Math.abs(p.lat)).toBeGreaterThan(50);
    }
  });

  it('annonce chaque freinage à 300, 200 puis 100 m', () => {
    const tags = chunks.flatMap(i => boardsOf(i).map(b => [i * CHUNK + b.s, b.tag!])).sort((a, b) => a[0] - b[0]).map(b => b[1]);
    expect(tags.slice(0, 6)).toEqual([3, 2, 1, 3, 2, 1]);
  });
});

import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { LAMP_EVERY, STREET, TOWERS, WALL_LAT, gantriesOf, glowsOf, groundHeight, lampsOf, towersOf, wallsOf } from '../src/render/gl/scenes/city-terrain';

const chunks = Array.from({ length: 48 }, (_, i) => i);

describe('voie rapide de la scène Ville', () => {
  it('ne déborde jamais sur la chaussée et descend au niveau des rues', () => {
    for (let lat = -4.4; lat <= 4.4; lat += 0.1) expect(groundHeight(lat)).toBeLessThan(0);
    expect(groundHeight(20)).toBeCloseTo(STREET);
  });

  it('garde les immeubles hors du viaduc, sur les rues', () => {
    for (const i of chunks) for (const t of towersOf(i)) {
      expect(Math.abs(t.lat) - 15 * t.size).toBeGreaterThan(WALL_LAT + 1);
      expect(t.y).toBe(STREET);
      expect(TOWERS[t.kind]).toBeGreaterThan(0);
    }
  });

  it('pose un parapet continu des deux côtés', () => {
    for (const side of [-1, 1]) {
      const at = chunks.flatMap(i => wallsOf(i).filter(w => Math.sign(w.lat) === side).map(w => i * CHUNK + w.s));
      expect(new Set(at.slice(1).map((s, k) => s - at[k]))).toEqual(new Set([8]));
    }
  });

  it('aligne les mâts sur la lumière calculée dans city-look.ts', () => {
    for (const i of chunks) for (const l of lampsOf(i)) expect((i * CHUNK + l.s) % LAMP_EVERY).toBe(l.lat > 0 ? 0 : LAMP_EVERY / 2);
    expect(3072 % LAMP_EVERY).toBe(0);
  });

  it('allume chaque lampe et pose un portique tous les 512 m', () => {
    for (const i of chunks) expect(glowsOf(i).length).toBeGreaterThanOrEqual(lampsOf(i).length);
    expect(chunks.flatMap(gantriesOf).length).toBe(6);
  });
});

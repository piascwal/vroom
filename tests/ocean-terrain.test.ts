import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { KINDS, OVER_ROAD, ROAD_CLEAR, SWIM, grassOf, groundHeight, plantsOf, thingsOf } from '../src/render/gl/scenes/ocean-terrain';

const chunks = Array.from({ length: 48 }, (_, i) => i);

describe('fond marin de la scène Sous l\'eau', () => {
  it('reste sous la chaussée sur toute sa largeur', () => {
    for (let s = 0; s < 3072; s += 7) for (const lat of [-ROAD_CLEAR, -2, 0, 3, ROAD_CLEAR]) expect(groundHeight(lat, s)).toBeLessThan(0);
  });

  it('ne pose ni rocher, ni corail, ni plante sur la route', () => {
    for (const t of chunks.flatMap(thingsOf)) if (!SWIM[t.kind]) expect(Math.abs(t.lat) - t.size * 1.25).toBeGreaterThan(ROAD_CLEAR);
    for (const p of chunks.flatMap(plantsOf)) expect(Math.abs(p.lat)).toBeGreaterThan(ROAD_CLEAR + 2);
    for (const p of chunks.flatMap(grassOf)) expect(Math.abs(p.lat)).toBeGreaterThan(ROAD_CLEAR + 1);
  });

  it('fait passer les animaux au large de la route ou bien au-dessus', () => {
    for (const t of chunks.flatMap(thingsOf)) {
      const radius = SWIM[t.kind];
      // la nage monte et descend d'un dixième du rayon
      if (radius && Math.abs(t.lat) - radius - t.size < ROAD_CLEAR) expect(t.y - radius * 0.1).toBeGreaterThan(OVER_ROAD - 1.2);
    }
  });

  it('peuple le parcours de toutes les espèces, toujours aux mêmes endroits', () => {
    const things = chunks.flatMap(thingsOf);
    expect(new Set(things.map(t => t.kind)).size).toBe(KINDS.length);
    expect(things.every(t => t.s >= 0 && t.s < CHUNK + 5 || !!SWIM[t.kind])).toBe(true);
    expect(thingsOf(5)).toEqual(thingsOf(5));
  });
});

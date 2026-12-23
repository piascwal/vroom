import { describe, expect, it } from 'vitest';
import { CHUNK } from '../src/render/gl/road-scene';
import { CLEAR, HALF, KINDS, ROAD_CLEAR, groundHeight, thingsOf } from '../src/render/gl/scenes/cartoon-terrain';
import { puffTree } from '../src/render/gl/toons';

const chunks = Array.from({ length: 48 }, (_, i) => i), things = chunks.flatMap(thingsOf);
const inSky = (kind: string): boolean => kind === 'cloud' || kind === 'balloon';

describe('prairie de la scène Cartoon', () => {
  it('reste sous la chaussée sur toute sa largeur', () => {
    for (let s = 0; s < 3072; s += 7) for (const lat of [-ROAD_CLEAR, -2, 0, 3, ROAD_CLEAR]) expect(groundHeight(lat, s)).toBeLessThan(0);
  });

  it('garde la route dégagée, au sol comme dans le ciel', () => {
    for (const t of things) {
      if (inSky(t.kind)) expect(t.y).toBeGreaterThan(20);
      else expect(Math.abs(t.lat) - HALF[t.kind] * t.size).toBeGreaterThanOrEqual(ROAD_CLEAR + CLEAR - 1e-9);
    }
  });

  it('montre chaque sorte d\'objet, toujours aux mêmes endroits', () => {
    expect(new Set(things.map(t => t.kind)).size).toBe(KINDS.length);
    expect(things.every(t => t.s >= 0 && t.s < CHUNK)).toBe(true);
    expect(thingsOf(7)).toEqual(thingsOf(7));
  });

  it('écrit la matière dans la longueur des normales', () => {
    const mesh = puffTree(1), found = new Set<number>();
    for (let i = 0; i < mesh.length; i += 6) found.add(Math.round(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) * 100) / 100);
    expect([...found].sort()).toEqual([1, 2]);
  });
});

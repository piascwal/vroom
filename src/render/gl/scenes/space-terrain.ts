// Piste spatiale : balises, dalles de verre et astéroïdes. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { hash2 } from '../noise';
import { CHUNK, type GlowSpot, type SolidSpot } from '../road-scene';

/** Bord lumineux de la piste ; les balises sont juste derrière, une tous les 32 m de chaque côté. */
export const EDGE = 4.2, POST_LAT = 4.55, POST_H = 1.3, POST_EVERY = 32;
export const SLAB = 8, ROCKS = 4;
/** Aucun astéroïde ne s'approche à moins de `CLEAR` mètres du bord de la piste. */
export const CLEAR = 2.5;

const every = (step: number): number[] => Array.from({ length: CHUNK / step }, (_, i) => i * step);

export const slabsOf = (): SolidSpot[] =>
  every(SLAB).flatMap(s => [1, -1].map(side => ({ lat: side * EDGE, y: 0, s: s + SLAB / 2, size: 1, yaw: side < 0 ? Math.PI : 0 })));

export const postsOf = (): SolidSpot[] =>
  every(POST_EVERY).flatMap(s => [1, -1].map(side => ({ lat: side * POST_LAT, y: 0, s, size: 1, yaw: side < 0 ? Math.PI : 0 })));

export const glowsOf = (): GlowSpot[] =>
  postsOf().map(({ lat, s }) => ({ lat, y: POST_H, s, size: 0.11, half: 220, tint: [0.36, 0.86, 1] }));

/** Champ d'astéroïdes : beaucoup de cailloux, peu de gros blocs, aussi sous le plan de la piste. */
export function rocksOf(index: number): (SolidSpot & { kind: number })[] {
  const out: (SolidSpot & { kind: number })[] = [];
  for (let i = 0; i < 7; i++) {
    const q = (k: number): number => hash2(index, i, 700 + k);
    if (q(0) > 0.62) continue;
    const size = 0.45 + q(1) ** 3.2 * 8, side = q(2) < 0.5 ? -1 : 1;
    out.push({
      lat: side * (EDGE + CLEAR + size * 1.3 + q(3) ** 1.5 * 130), y: q(4) < 0.35 ? -(size + 2 + q(5) * 38) : q(5) * 70,
      s: q(6) * CHUNK, size, yaw: q(7) * Math.PI * 2, tag: 1 + Math.floor(q(8) * 97), kind: Math.floor(q(9) * ROCKS),
    });
  }
  return out;
}

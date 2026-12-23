// Montagne : route enneigée entre les sapins, au pied d'un massif.
import type { SceneSpec } from '../road-scene';
import { FIR_HALF_WIDTH, branchTexture, firGeometry, rockGeometry } from '../plants';
import { MOUNTAIN_LOOK } from './mountain-look';
import { forestDensity, groundHeight, polesOf, rocksOf, treesOf } from './mountain-terrain';
import massifUrl from '../../../assets/massif.webp';

const VARIANTS = 3;

export function createScene(): SceneSpec {
  return {
    look: MOUNTAIN_LOOK,
    sun: { az: -78 * Math.PI / 180, el: 25 * Math.PI / 180 },   // ceux de tools/paysages/massif.mjs
    panorama: { url: massifUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: forestDensity,
    plants: Array.from({ length: VARIANTS }, (_, v) => ({ geometry: firGeometry(v), half: FIR_HALF_WIDTH })),
    plantsOf: chunk => treesOf(chunk, VARIANTS),
    leafTexture: branchTexture,
    solids: [
      { mesh: rockGeometry(), range: 190, spotsOf: rocksOf },
      { mesh: poleGeometry(), range: 320, spotsOf: polesOf },
    ],
    shadow: { half: 78, depth: 170 },
    particles: { count: 420, tint: [0.98, 0.99, 1], fall: 1 },
  };
}

/** Jalon à neige : une perche octogonale de 2,4 m, sommet compris. */
function poleGeometry(): Float32Array {
  const out: number[] = [], r = 0.035, top = 2.4;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, b = (i + 1) / 8 * Math.PI * 2;
    const A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)];
    const v = (p: number[], y: number): number[] => [p[0] * r, y, p[1] * r, p[0], 0, p[1]];
    out.push(...v(A, 0), ...v(B, 0), ...v(B, top), ...v(A, 0), ...v(B, top), ...v(A, top));
  }
  return new Float32Array(out);
}

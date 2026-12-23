// Désert : route droite entre les cactus, mesas de grès rouge à l'horizon.
import type { SceneSpec } from '../road-scene';
import { rockGeometry } from '../plants';
import { SHRUB_HALF_WIDTH, foliageTexture, shrubGeometry, tuftGeometry } from '../foliage';
import { PEAR_HALF_WIDTH, SAGUARO_HALF_WIDTH, pricklyPearGeometry, saguaroGeometry } from '../succulents';
import { bar, box, wire, type P3 } from '../solids';
import { DESERT_LOOK } from './desert-look';
import { POLE_EVERY, grassOf, groundHeight, pebblesOf, plantsOf, polesOf, rocksOf, wash } from './desert-terrain';
import mesasUrl from '../../../assets/mesas.webp';

export function createScene(): SceneSpec {
  return {
    look: DESERT_LOOK,
    sun: { az: -62 * Math.PI / 180, el: 27 * Math.PI / 180 },   // ceux de tools/paysages/mesas.mjs
    panorama: { url: mesasUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: wash,
    // l'ordre est celui de `Variant` dans desert-terrain.ts
    plants: [
      ...[0, 1, 2].map(v => ({ geometry: saguaroGeometry(v), half: SAGUARO_HALF_WIDTH })),
      { geometry: pricklyPearGeometry(), half: PEAR_HALF_WIDTH },
      { geometry: shrubGeometry(2), half: SHRUB_HALF_WIDTH },
    ],
    plantsOf,
    leafTexture: foliageTexture,
    // l'ordre fixe `uKind` dans desert-look.ts
    solids: [
      { mesh: rockGeometry(), range: 420, shadow: true, spotsOf: rocksOf },
      { mesh: rockGeometry(), range: 55, spotsOf: pebblesOf },
      { mesh: poleGeometry(), range: 520, shadow: true, spotsOf: polesOf },
      { mesh: wireGeometry(), range: 330, behind: POLE_EVERY, thin: 0.6, spotsOf: polesOf },
    ],
    grass: { geometry: tuftGeometry(), range: 50, spotsOf: grassOf },
    shadow: { half: 72, depth: 170 },
    particles: { count: 60, tint: [0.96, 0.80, 0.58], fall: 0.03 },
  };
}

const ARM_Y = 7.9, WIRES = [-0.95, 0.95];

function poleGeometry(): Float32Array {
  const out: number[] = [];
  bar(out, [0, -1, 0], [0, 8.5, 0], 0.15, 0.10, 10);
  box(out, [-1.15, 1.15], [ARM_Y - 0.20, ARM_Y - 0.06], [-0.17, -0.06]);
  for (const x of WIRES) box(out, [x - 0.035, x + 0.035], [ARM_Y - 0.06, ARM_Y + 0.08], [-0.15, -0.08]);
  return new Float32Array(out);
}

/** Deux fils, du poteau au suivant, avec 0,9 m de flèche. */
function wireGeometry(): Float32Array {
  const out: number[] = [], N = 20;
  for (const x of WIRES) {
    const at = (k: number): P3 => { const t = k / N; return [x, ARM_Y + 0.08 - 0.9 * 4 * t * (1 - t), t * POLE_EVERY - 0.11]; };
    for (let i = 0; i < N; i++) wire(out, at(i), at(i + 1));
  }
  return new Float32Array(out);
}

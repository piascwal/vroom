// Nuit : route de campagne sous la lune, sapins et chênes pris dans les phares.
import type { SceneSpec } from '../road-scene';
import { FIR_HALF_WIDTH, firGeometry } from '../plants';
import { OAK_HALF_WIDTH, SHRUB_HALF_WIDTH, oakGeometry, shrubGeometry, tuftGeometry } from '../foliage';
import { box } from '../solids';
import { atlas, fir, grass, leaves, postGeometry } from './woodland';
import { NIGHT_LOOK } from './night-look';
import { glowsOf, grassOf, groundHeight, plantsOf, postsOf, studsOf, woods } from './night-terrain';
import hillsUrl from '../../../assets/collines-nuit.webp';

export function createScene(): SceneSpec {
  return {
    look: NIGHT_LOOK,
    sun: { az: 17 * Math.PI / 180, el: 12 * Math.PI / 180 },    // la lune, celle de tools/paysages/nuit.mjs
    panorama: { url: hillsUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: woods,
    // l'ordre est celui de `Variant` dans night-terrain.ts
    plants: [
      ...[0, 1].map(v => ({ geometry: fir(firGeometry(v)), half: FIR_HALF_WIDTH })),
      ...[0, 1].map(v => ({ geometry: leaves(oakGeometry(v)), half: OAK_HALF_WIDTH })),
      { geometry: leaves(shrubGeometry(1)), half: SHRUB_HALF_WIDTH },
    ],
    plantsOf,
    leafTexture: atlas,
    solids: [
      { mesh: postGeometry(), range: 260, shadow: true, spotsOf: postsOf },
      { mesh: studGeometry(), range: 70, spotsOf: studsOf },
    ],
    grass: { geometry: grass(tuftGeometry()), range: 58, spotsOf: grassOf },
    glows: { range: 420, spotsOf: glowsOf },
    shadow: { half: 80, depth: 260, rise: 48, ahead: 95 },
    particles: { count: 70, tint: [0.30, 0.33, 0.38], fall: 0.05 },
  };
}

function studGeometry(): Float32Array {
  const out: number[] = [];
  box(out, [-0.055, 0.055], [0, 0.03], [-0.05, 0.05]);
  return new Float32Array(out);
}

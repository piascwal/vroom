// Orage : route de campagne détrempée, pluie battante, éclairs qui illuminent tout le paysage.
import type { SceneSpec } from '../road-scene';
import { FIR_HALF_WIDTH, firGeometry } from '../plants';
import { OAK_HALF_WIDTH, POPLAR_HALF_WIDTH, SHRUB_HALF_WIDTH, oakGeometry, poplarGeometry, shrubGeometry, tuftGeometry } from '../foliage';
import { atlas, fir, grass, leaves, postGeometry } from './woodland';
import { STORM_LOOK } from './storm-look';
import { glowsOf, grassOf, groundHeight, plantsOf, postsOf, woods } from './storm-terrain';
import hillsUrl from '../../../assets/collines-orage.webp';

export function createScene(): SceneSpec {
  return {
    look: STORM_LOOK,
    sun: { az: 30 * Math.PI / 180, el: 52 * Math.PI / 180 },    // le ciel est couvert : à peine une direction
    panorama: { url: hillsUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: woods,
    // l'ordre est celui de `Variant` dans storm-terrain.ts
    plants: [
      ...[0, 1].map(v => ({ geometry: fir(firGeometry(v)), half: FIR_HALF_WIDTH })),
      ...[0, 1].map(v => ({ geometry: leaves(oakGeometry(v)), half: OAK_HALF_WIDTH })),
      { geometry: leaves(shrubGeometry(1)), half: SHRUB_HALF_WIDTH },
      { geometry: leaves(poplarGeometry(0)), half: POPLAR_HALF_WIDTH },
    ],
    plantsOf,
    leafTexture: atlas,
    solids: [{ mesh: postGeometry(), range: 260, shadow: true, spotsOf: postsOf }],
    grass: { geometry: grass(tuftGeometry()), range: 58, spotsOf: grassOf },
    glows: { range: 300, spotsOf: glowsOf },
    shadow: { half: 70, depth: 120 },
    particles: { count: 0, tint: [0, 0, 0], fall: 0 },
    rain: { count: 4200, tint: [0.50, 0.56, 0.64] },
    wind: 0.016,
  };
}

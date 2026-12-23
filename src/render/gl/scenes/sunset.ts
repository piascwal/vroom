// Coucher de soleil : route de campagne à contre-jour, pins parasols, cyprès et foin coupé.
import type { SceneSpec } from '../road-scene';
import { CYPRESS_HALF_WIDTH, PINE_HALF_WIDTH, SHRUB_HALF_WIDTH, cypressGeometry, foliageTexture, pineGeometry, shrubGeometry, tuftGeometry } from '../foliage';
import { SUNSET_LOOK } from './sunset-look';
import { balesOf, grassOf, groundHeight, mown, plantsOf } from './sunset-terrain';
import hillsUrl from '../../../assets/collines.webp';

export function createScene(): SceneSpec {
  return {
    look: SUNSET_LOOK,
    sun: { az: -14 * Math.PI / 180, el: 6 * Math.PI / 180 },    // ceux de tools/paysages/collines.mjs
    follow: 0.25,                                               // le soleil revient devant après un virage
    panorama: { url: hillsUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: mown,
    // l'ordre est celui de `Variant` dans sunset-terrain.ts
    plants: [
      ...[0, 1, 2].map(v => ({ geometry: pineGeometry(v), half: PINE_HALF_WIDTH })),
      ...[0, 1].map(v => ({ geometry: cypressGeometry(v), half: CYPRESS_HALF_WIDTH })),
      { geometry: shrubGeometry(0), half: SHRUB_HALF_WIDTH },
    ],
    plantsOf,
    leafTexture: foliageTexture,
    solids: [{ mesh: baleGeometry(), range: 260, shadow: true, spotsOf: balesOf }],
    grass: { geometry: tuftGeometry(), range: 62, spotsOf: grassOf },
    shadow: { half: 80, depth: 300, rise: 34, ahead: 110 },
    particles: { count: 110, tint: [1, 0.80, 0.48], fall: 0.05 },
  };
}

/** Botte ronde couchée : cylindre d'axe x, arêtes adoucies, posé sur y = 0. Rayon 0,75 m, longueur 1,2 m. */
function baleGeometry(): Float32Array {
  const out: number[] = [], N = 28, R = 0.75, L = 0.6;
  // profil : de l'axe d'une face à l'axe de l'autre ; [x, rayon, normale x, normale radiale]
  const side = [[L, 0, 1, 0], [L, R - 0.09, 1, 0], [L - 0.03, R - 0.03, 0.7, 0.7], [L - 0.09, R, 0, 1]];
  const profile = [...side, ...side.slice().reverse().map(([x, r, nx, nr]) => [-x, r, -nx, nr])];
  const v = (p: number[], i: number): number[] => {
    const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return [p[0], R * 0.97 + p[1] * s, p[1] * c, p[2], p[3] * s, p[3] * c];
  };
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < N; i++) {
    const [a, b] = [profile[k], profile[k + 1]];
    out.push(...v(a, i), ...v(b, i), ...v(b, i + 1), ...v(a, i), ...v(b, i + 1), ...v(a, i + 1));
  }
  return new Float32Array(out);
}

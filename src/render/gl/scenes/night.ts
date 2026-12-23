// Nuit : route de campagne sous la lune, sapins et chênes pris dans les phares.
import type { SceneSpec } from '../road-scene';
import { FIR_HALF_WIDTH, branchTexture, firGeometry } from '../plants';
import { OAK_HALF_WIDTH, SHRUB_HALF_WIDTH, foliageTexture, moveUv, oakGeometry, shrubGeometry, tuftGeometry } from '../foliage';
import { NIGHT_LOOK } from './night-look';
import { glowsOf, grassOf, groundHeight, plantsOf, postsOf, studsOf, woods } from './night-terrain';
import hillsUrl from '../../../assets/collines-nuit.webp';

// Atlas : à gauche la branche de sapin ; à droite les feuilles, au-dessus des herbes
const fir = (g: Float32Array): Float32Array => moveUv(g, 0, 0.5, 0, 1);
const leaves = (g: Float32Array): Float32Array => moveUv(g, 0.5, 1, 0.5, 0.5);
const grass = (g: Float32Array): Float32Array => moveUv(g, 0, 1, 0, 0.5);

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
      { mesh: box(0.055, 0.03, 0.05), range: 70, spotsOf: studsOf },
    ],
    grass: { geometry: grass(tuftGeometry()), range: 58, spotsOf: grassOf },
    glows: { range: 420, spotsOf: glowsOf },
    shadow: { half: 80, depth: 260, rise: 48, ahead: 95 },
    particles: { count: 70, tint: [0.30, 0.33, 0.38], fall: 0.05 },
  };
}

function atlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas'), foliage = foliageTexture();
  cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d')!;
  g.drawImage(branchTexture(false), 0, 0);
  g.drawImage(foliage, 0, 0, 512, 512, 512, 0, 512, 512);
  g.drawImage(foliage, 512, 0, 512, 512, 512, 512, 512, 512);
  return cv;
}

/** Pavé posé au sol, demi-largeur, hauteur et demi-profondeur en mètres. */
function box(w: number, h: number, d: number): Float32Array {
  const out: number[] = [];
  const face = (n: number[], a: number[], b: number[], c: number[], e: number[]): void => { for (const v of [a, b, c, a, c, e]) out.push(...v, ...n); };
  face([0, 0, -1], [-w, 0, -d], [w, 0, -d], [w, h, -d], [-w, h, -d]);
  face([0, 0, 1], [-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]);
  face([-1, 0, 0], [-w, 0, -d], [-w, 0, d], [-w, h, d], [-w, h, -d]);
  face([1, 0, 0], [w, 0, -d], [w, 0, d], [w, h, d], [w, h, -d]);
  face([0, 1, 0], [-w, h, -d], [w, h, -d], [w, h, d], [-w, h, d]);
  return new Float32Array(out);
}

/** Balise : corps cylindrique de 1 m, tronqué en biseau. */
function postGeometry(): Float32Array {
  const out: number[] = [], N = 14, R = 0.065;
  const p = (i: number, top: boolean): number[] => { const a = i / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); return [x * R, top ? 1 + z * 0.045 : 0, z * R, x, 0, z]; };
  const cap = (i: number): number[] => [...p(i, true).slice(0, 3), 0, 0.82, -0.57];
  for (let i = 0; i < N; i++) {
    out.push(...p(i, false), ...p(i + 1, false), ...p(i + 1, true), ...p(i, false), ...p(i + 1, true), ...p(i, true));
    out.push(0, 1, 0, 0, 0.82, -0.57, ...cap(i), ...cap(i + 1));
  }
  return new Float32Array(out);
}

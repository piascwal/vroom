// Circuit : piste entre deux murs, vibreurs, pneus, grillage, tribunes et peupliers.
import type { SceneSpec } from '../road-scene';
import { OAK_HALF_WIDTH, POPLAR_HALF_WIDTH, foliageTexture, oakGeometry, poplarGeometry, tuftGeometry } from '../foliage';
import { bar, box, quad, wire } from '../solids';
import { CIRCUIT_LOOK } from './circuit-look';
import { PANEL, boardsOf, grassOf, groundHeight, marshalsOf, mown, plantsOf, standsOf, towersOf, tyresOf, wallsOf } from './circuit-terrain';
import hillsUrl from '../../../assets/vallons.webp';

const mesh = (build: (out: number[]) => void): Float32Array => { const out: number[] = []; build(out); return new Float32Array(out); };

export function createScene(): SceneSpec {
  return {
    look: CIRCUIT_LOOK,
    sun: { az: -52 * Math.PI / 180, el: 46 * Math.PI / 180 },   // ceux de tools/paysages/vallons.mjs
    panorama: { url: hillsUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: mown,
    // l'ordre est celui de `Variant` dans circuit-terrain.ts
    plants: [
      ...[0, 1].map(v => ({ geometry: poplarGeometry(v), half: POPLAR_HALF_WIDTH })),
      ...[2, 3].map(v => ({ geometry: oakGeometry(v), half: OAK_HALF_WIDTH })),
    ],
    plantsOf,
    leafTexture: foliageTexture,
    // l'ordre fixe `uKind` dans circuit-look.ts
    solids: [
      { mesh: mesh(o => box(o, [-0.15, 0.15], [-0.3, 1], [-PANEL / 2, PANEL / 2])), range: 700, shadow: true, behind: 10, spotsOf: wallsOf },
      { mesh: mesh(posts), range: 260, shadow: true, behind: 10, spotsOf: wallsOf },
      { mesh: mesh(tyres), range: 320, shadow: true, spotsOf: tyresOf },
      { mesh: mesh(marshalPost), range: 420, shadow: true, spotsOf: marshalsOf },
      { mesh: mesh(board), range: 420, shadow: true, spotsOf: boardsOf },
      { mesh: mesh(tower), range: 640, shadow: true, behind: 30, spotsOf: towersOf },
      { mesh: mesh(stand), range: 660, behind: 30, spotsOf: standsOf },
      { mesh: mesh(crowd), range: 660, behind: 30, spotsOf: standsOf },
      { mesh: mesh(cables), range: 420, behind: 10, thin: 0.45, spotsOf: wallsOf },
      { mesh: mesh(o => quad(o, [0, 1, -PANEL / 2], [0, 1, PANEL / 2], [0, 4.4, PANEL / 2], [0, 4.4, -PANEL / 2], [-1, 0, 0])), range: 420, behind: 10, spotsOf: wallsOf },
    ],
    grass: { geometry: tuftGeometry(), range: 46, spotsOf: grassOf },
    shadow: { half: 72, depth: 150 },
    particles: { count: 30, tint: [0.95, 0.95, 0.9], fall: 0.02 },
  };
}

/** Poteaux du grillage, tous les 4 m, dont la potence penche vers la piste. */
function posts(out: number[]): void {
  for (const z of [-4, 0, 4]) {
    bar(out, [0.08, 0.5, z], [0.08, 4.4, z], 0.045);
    bar(out, [0.08, 4.4, z], [-0.45, 4.8, z], 0.04);
  }
}

function cables(out: number[]): void {
  for (const [x, y] of [[0.03, 4.38], [0.03, 2.7], [-0.45, 4.8]]) for (let z = -6; z < 6; z += 4) wire(out, [x, y, z], [x, y, z + 4]);
}

/** Six colonnes de cinq pneus à plat. */
function tyres(out: number[]): void {
  const R = 0.32, H = 0.225, N = 14;
  const profile: [number, number, number, number][] = [[R - 0.05, 0, 0.6, -0.8], [R, 0.05, 1, 0], [R, H - 0.05, 1, 0], [R - 0.05, H, 0.6, 0.8]];
  for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) {
    const z0 = (c - 2.5) * R * 2, x0 = (r % 2) * 0.015, y0 = r * H;
    const v = (p: [number, number, number, number], i: number): number[] => { const a = i / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); return [x0 + x * p[0], y0 + p[1], z0 + z * p[0], x * p[2], p[3], z * p[2]]; };
    const ring = (a: [number, number, number, number], b: [number, number, number, number]): void => {
      for (let i = 0; i < N; i++) out.push(...v(a, i), ...v(a, i + 1), ...v(b, i + 1), ...v(a, i), ...v(b, i + 1), ...v(b, i));
    };
    for (let k = 0; k < 3; k++) ring(profile[k], profile[k + 1]);
    if (r === 4) { ring([R - 0.05, H, 0, 1], [0.17, H - 0.01, 0, 1]); ring([0.17, H - 0.01, -1, 0], [0.17, 0, -1, 0]); }
  }
}

/** Cabine de commissaire, son auvent et son drapeau vert. */
function marshalPost(out: number[]): void {
  box(out, [-0.7, 0.7], [0, 2.1], [-0.6, 0.6]);
  box(out, [-0.88, 0.88], [2.1, 2.24], [-0.85, 0.7]);
  bar(out, [0.86, 0, -0.3], [0.86, 3.3, -0.3], 0.025);
  quad(out, [0.88, 2.9, -0.3], [1.42, 2.86, -0.22], [1.42, 3.22, -0.22], [0.88, 3.26, -0.3], [0.1, 0, -1]);
}

function board(out: number[]): void {
  for (const x of [-0.4, 0.4]) bar(out, [x, 0, 0.04], [x, 1.7, 0.04], 0.03);
  box(out, [-0.6, 0.6], [0.86, 1.72], [-0.02, 0.02]);
}

/** Pylône d'éclairage : treillis et rampe de projecteurs. */
function tower(out: number[]): void {
  const H = 26, N = 13, at = (sx: number, sz: number, t: number): [number, number, number] => { const w = 0.9 - 0.6 * t; return [sx * w, t * H, sz * w]; };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach(([x, z], k) => {
    bar(out, at(x, z, 0), at(x, z, 1), 0.075, 0.05, 5);
    const [x2, z2] = corners[(k + 1) % 4];
    for (let i = 0; i < N; i++) bar(out, i % 2 ? at(x, z, i / N) : at(x2, z2, i / N), i % 2 ? at(x2, z2, (i + 1) / N) : at(x, z, (i + 1) / N), 0.03, 0.03, 4);
  });
  box(out, [-2.2, 2.2], [H, H + 1.9], [-0.25, 0.1]);
}

const ROWS = 15, DEPTH = 0.85, RISE = 0.52, FOOT = 1.5, HALF = 27;

/** Tribune couverte : gradins, joues, mur arrière, auvent sur poteaux. */
function stand(out: number[]): void {
  box(out, [-0.25, 0], [-2, FOOT + 0.9], [-HALF, HALF]);
  for (let r = 0; r < ROWS; r++) box(out, [r * DEPTH, ROWS * DEPTH], [FOOT + (r - 1) * RISE, FOOT + r * RISE], [-HALF, HALF]);
  const back = ROWS * DEPTH, top = FOOT + ROWS * RISE + 4.4;
  box(out, [back, back + 0.3], [-2, top], [-HALF, HALF]);
  for (const z of [-HALF - 0.3, HALF]) box(out, [0, back], [-2, FOOT + 0.4], [z, z + 0.3]);
  // auvent en pente douce, relevé vers la piste
  const lip = top + 1.5;
  quad(out, [1.5, lip, -HALF - 1], [1.5, lip, HALF + 1], [back + 1, top, HALF + 1], [back + 1, top, -HALF - 1], [0.12, 0.99, 0]);
  quad(out, [1.5, lip - 0.35, -HALF - 1], [1.5, lip - 0.35, HALF + 1], [back + 1, top - 0.35, HALF + 1], [back + 1, top - 0.35, -HALF - 1], [-0.12, -0.99, 0]);
  quad(out, [1.5, lip - 0.35, -HALF - 1], [1.5, lip - 0.35, HALF + 1], [1.5, lip, HALF + 1], [1.5, lip, -HALF - 1], [-1, 0, 0]);
  for (const z of [-HALF - 1, HALF + 1]) quad(out, [1.5, lip - 0.35, z], [back + 1, top - 0.35, z], [back + 1, top, z], [1.5, lip, z], [0, 0, Math.sign(z)]);
  for (let z = -HALF + 3; z <= HALF; z += 12) bar(out, [back - 3.2, FOOT + (ROWS - 4) * RISE, z], [back - 3.2, top + 0.2, z], 0.13);
}

/** Un rideau par rang : le shader y découpe les spectateurs. */
function crowd(out: number[]): void {
  for (let r = 0; r < ROWS; r++) {
    const x = r * DEPTH + 0.45, y = FOOT + r * RISE;
    quad(out, [x, y, -HALF], [x, y, HALF], [x, y + 1.05, HALF], [x, y + 1.05, -HALF], [-1, 0, 0]);
  }
}

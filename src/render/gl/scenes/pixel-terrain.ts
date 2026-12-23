// Monde en blocs d'un mètre : relief en marches, arbres, animaux, personnages, scène Pixel World.
// Calcul pur, sans WebGL. Mêmes repères que mountain-terrain.ts.
import { fbm2, hash2, smoothstep } from '../noise';
import { CHUNK, type GlowSpot, type SolidSpot } from '../road-scene';
import { columns } from '../voxels';

/** La route occupe huit blocs de large. */
export const ROAD = 4;
// colonnes d'un mètre près de la route, de quatre au loin
// (la première passe sous le bord de la route)
const EDGES = [ROAD - 1, ...Array.from({ length: 61 }, (_, i) => ROAD + i), ...Array.from({ length: 76 }, (_, i) => 68 + i * 4)];

/** Hauteur du sol, toujours un nombre entier de blocs ; zéro au bord de la route, un peu moins dessous. */
export function groundHeight(lat: number, s: number): number {
  if (Math.abs(lat) < ROAD) return -0.06;
  const a = Math.abs(lat), side = lat < 0 ? 37 : 0;
  const near = smoothstep(7, 44, a) * (fbm2((a + side) / 30, s / 30, 3, 21 + side) * 13 - 3.6);
  const far = smoothstep(55, 300, a) * fbm2((a + side) / 95, s / 95, 3, 33 + side) * 52;
  return Math.max(0, Math.floor(near + far));
}

export const terrainOf = (index: number): Float32Array => columns(EDGES, CHUNK, index * CHUNK, groundHeight);

/** Rang de chaque sorte d'objet, dans l'ordre de pixel.ts et de `uKind` (pixel-look.ts). */
export const KINDS = ['oak', 'tall', 'small', 'cow', 'pig', 'villager', 'torch', 'fence', 'cobble'] as const;
export type Kind = typeof KINDS[number];
const TREES: Kind[] = ['oak', 'oak', 'tall', 'small'];
/** Place libre autour d'un arbre : la largeur de son feuillage. */
const CROWN = 3;

export interface Thing extends SolidSpot { kind: Kind }

export function thingsOf(index: number): Thing[] {
  const out: Thing[] = [], taken: [number, number, number][] = [];
  for (const side of [-1, 1]) {
    const q = (i: number, k: number): number => hash2(index, i * 2 + (side > 0 ? 1 : 0), 900 + k);
    const put = (kind: Kind, i: number, lat: number, s: number, room: number, yaw: number): void => {
      // sur la grille des blocs, et jamais l'un dans l'autre
      const a = Math.floor(lat) + 0.5, z = Math.floor(s) + 0.5;
      if (taken.some(([x, y, r]) => Math.abs(x - side * a) < r + room && Math.abs(y - z) < r + room)) return;
      taken.push([side * a, z, room]);
      out.push({ kind, lat: side * a, y: groundHeight(side * a, index * CHUNK + z), s: z, size: 1, yaw, tag: 1 + Math.floor(q(i, 9) * 97) });
    };
    const quarter = (i: number): number => Math.floor(q(i, 5) * 4) * Math.PI / 2;
    if (((index % 2) + 2) % 2 === (side > 0 ? 0 : 1)) put('torch', 90, 5, 20, 0.5, 0);
    if (q(50, 0) < 0.5) put('fence', 50, 6 + q(50, 1) * 1.99, 4 + q(50, 2) * 50, 2, 0);
    if (q(51, 0) < 0.45) put('cobble', 51, 7 + q(51, 1) * 5, 3 + q(51, 2) * 56, 1.2, quarter(51));
    if (q(52, 0) < 0.42) put('villager', 52, 6 + q(52, 1) * 4, 2 + q(52, 2) * 58, 0.6, Math.PI * 2 * q(52, 5));
    for (let i = 53; i < 56; i++) if (q(i, 0) < 0.42) put(q(i, 3) < 0.55 ? 'cow' : 'pig', i, 8 + q(i, 1) * 14, 2 + q(i, 2) * 58, 1.2, Math.PI * 2 * q(i, 5));
    for (let i = 0; i < 9; i++) if (q(i, 0) < 0.8) put(TREES[Math.floor(q(i, 3) * 4)], i, 9 + q(i, 1) ** 1.3 * 50, q(i, 2) * CHUNK * 0.999, CROWN, quarter(i));
    for (let i = 10; i < 26; i++) if (q(i, 0) < 0.7) {
      const lat = 68 + Math.floor(q(i, 1) * 50) * 4 + 1.5;
      put(TREES[Math.floor(q(i, 3) * 4)], i, lat, Math.floor(q(i, 2) * CHUNK / 4) * 4 + 1.5, CROWN, quarter(i));
    }
  }
  return out;
}

export const glowsOf = (index: number): GlowSpot[] =>
  thingsOf(index).filter(t => t.kind === 'torch').map(({ lat, y, s }) => ({ lat, y: y + 1.62, s, size: 0.10, half: 60, tint: [0.75, 0.42, 0.12] }));

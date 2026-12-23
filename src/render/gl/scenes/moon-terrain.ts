// Plaine lunaire : cratères, ondulations et rochers. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe du chemin, `s` le long du chemin.
import { fbm2, hash2, smoothstep } from '../noise';
import { CHUNK, type SolidSpot } from '../road-scene';

export const ROAD_CLEAR = 4.75;

export interface Crater { lat: number; s: number; r: number }

/** Cratères par taille : un au plus par case. Les plus petits sont dessinés par le shader (`pits`). */
const FAMILIES = [{ cell: 34, low: 4, more: 7, share: 0.62 }, { cell: 120, low: 17, more: 28, share: 0.70 }];

export function craterIn(family: number, i: number, j: number): Crater | null {
  const { cell, low, more, share } = FAMILIES[family], q = (k: number): number => hash2(i, j, 700 + family * 20 + k);
  if (q(0) > share) return null;
  const c = { lat: (i + 0.15 + 0.7 * q(1)) * cell, s: (j + 0.15 + 0.7 * q(2)) * cell, r: low + more * q(3) ** 2 };
  // le rebord s'étend à 1,7 rayon : il ne touche pas le chemin ; trop loin et trop petit, le maillage le déformerait
  return Math.abs(c.lat) - 1.7 * c.r < ROAD_CLEAR + 1 || c.r < Math.abs(c.lat) * 0.17 ? null : c;
}

/** Profil d'un cratère de rayon 1 : cuvette à fond plat, rebord relevé qui retombe au-dehors. */
export function craterProfile(q: number): number {
  if (q >= 1.7) return 0;
  if (q < 1) return -0.34 + 0.44 * smoothstep(0.25, 1, q);
  return 0.10 * (1 - smoothstep(1, 1.7, q));
}

function craters(lat: number, s: number): number {
  let h = 0;
  for (let f = 0; f < FAMILIES.length; f++) {
    const { cell } = FAMILIES[f], i0 = Math.floor(lat / cell), j0 = Math.floor(s / cell);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      const c = craterIn(f, i, j);
      if (c) h += c.r * craterProfile(Math.hypot(lat - c.lat, s - c.s) / c.r);
    }
  }
  return h;
}

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), e = a - ROAD_CLEAR;
  if (e <= 0) return -0.05;
  const swell = (fbm2(lat / 70 + (lat < 0 ? 5 : 0), s / 80, 3, 41) - 0.42) * 14 * smoothstep(8, 150, e) + (fbm2(lat / 9, s / 9, 2, 43) - 0.5) * 0.7 * smoothstep(0.5, 6, e);
  // bourrelet de poussière repoussée par les passages
  const berm = 0.10 * smoothstep(0, 1.1, e) * (1 - smoothstep(1.2, 3.4, e));
  return -0.05 + 0.05 * smoothstep(0, 0.8, e) + berm + swell + craters(lat, s);
}

export const ROCKS = 3;
export interface Rock extends SolidSpot { kind: number }

export function rocksOf(index: number): Rock[] {
  const out: Rock[] = [], origin = index * CHUNK, q = (i: number, k: number): number => hash2(index, i, 800 + k);
  const put = (i: number, kind: number, off: number, size: number): void => {
    const lat = (q(i, 0) < 0.5 ? -1 : 1) * (ROAD_CLEAR + 0.3 + size * 1.4 + off), s = q(i, 1) * CHUNK;
    out.push({ kind, lat, s, y: groundHeight(lat, origin + s) - 0.28 * size, size, yaw: q(i, 2) * Math.PI * 2, tag: 1 + Math.floor(q(i, 3) * 97) });
  };
  // cailloux (rang 0), rochers (1) et blocs (2)
  for (let i = 0; i < 90; i++) put(i, 0, 17 * q(i, 4) ** 1.6, 0.05 + 0.20 * q(i, 5) ** 3);
  for (let i = 100; i < 114; i++) put(i, 1, 55 * q(i, 4) ** 1.4, 0.22 + 0.9 * q(i, 5) ** 2.5);
  for (let i = 200; i < 202; i++) if (q(i, 6) < 0.6) put(i, 2, 5 + 130 * q(i, 4) ** 1.3, 1.2 + 2.6 * q(i, 5) ** 2);
  return out;
}

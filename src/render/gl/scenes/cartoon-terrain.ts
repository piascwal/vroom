// Prairie du monde Cartoon : collines rondes, arbres en boules, champignons et fleurs. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type SolidSpot } from '../road-scene';

export const ROAD_CLEAR = 4.75;

export function groundHeight(lat: number, s: number): number {
  const e = Math.abs(lat) - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  const side = lat < 0 ? 5.3 : 0;
  const hills = smoothstep(0.30, 0.85, noise2(lat / 46 + side, s / 58, 21)) * 13 + noise2(lat / 21 + side, s / 26, 23) * 2.2;
  return -0.12 + 0.12 * smoothstep(0, 0.5, e) + smoothstep(3, 42, e) * hills;
}

/** Rang de chaque sorte d'objet, dans l'ordre de cartoon.ts et de `uKind` (cartoon-look.ts). */
export const KINDS = ['puffA', 'puffB', 'cone', 'egg', 'bush', 'mushroom', 'flower', 'tuft', 'stone', 'cloud', 'balloon'] as const;
export type Kind = typeof KINDS[number];
export interface Thing extends SolidSpot { kind: Kind }
/** Demi-largeur au sol, en fraction de la taille. */
export const HALF: Record<Kind, number> = { puffA: 0.42, puffB: 0.42, cone: 0.28, egg: 0.2, bush: 0.85, mushroom: 0.46, flower: 0.33, tuft: 0.8, stone: 1.1, cloud: 1.05, balloon: 0.5 };
/** Distance libre entre la route et le bord d'un objet, en mètres. */
export const CLEAR = 0.9;

export function thingsOf(index: number): Thing[] {
  const out: Thing[] = [], origin = index * CHUNK;
  const q = (i: number, k: number): number => hash2(index, i, 500 + k);
  const side = (i: number): number => (q(i, 0) < 0.5 ? -1 : 1);
  const taken: { lat: number; s: number; r: number }[] = [];
  // `off` : écart au bord de la chaussée ; un objet qui en toucherait un autre n'est pas posé
  const settle = (kind: Kind, i: number, off: number, size: number, sink: number, sign = side(i), at = q(i, 1) * CHUNK): void => {
    const r = HALF[kind] * size, lat = sign * (ROAD_CLEAR + CLEAR + r + off);
    if (taken.some(t => Math.hypot(t.lat - lat, t.s - at) < (t.r + r) * 0.9)) return;
    taken.push({ lat, s: at, r });
    out.push({ kind, lat, s: at, y: groundHeight(lat, origin + at) - sink * size, size, yaw: kind === 'flower' || kind === 'tuft' ? (q(i, 2) - 0.5) * 1.2 : q(i, 2) * Math.PI * 2, tag: 1 + Math.floor(q(i, 3) * 97) });
  };
  // arbres : par bosquets sur les collines, quelques-uns seuls près de la route
  for (let i = 0; i < 34; i++) {
    const off = 2.5 + 95 * q(i, 4) ** 1.7, sign = side(i), grove = fbm2(off / 30 + (sign < 0 ? 4 : 0), (origin + q(i, 1) * CHUNK) / 40, 2, 31);
    if (q(i, 5) > smoothstep(0.38, 0.62, grove) * 0.85 + 0.12) continue;
    const pick = q(i, 6), kind: Kind = pick < 0.32 ? 'puffA' : pick < 0.60 ? 'puffB' : pick < 0.82 ? 'cone' : 'egg';
    settle(kind, i, off, 5 + 4.5 * q(i, 7), 0.015, sign);
  }
  for (let i = 40; i < 43; i++) if (q(i, 5) < 0.45) settle('mushroom', i, 0.6 + 14 * q(i, 4) ** 1.5, 1.0 + 2.2 * q(i, 7) ** 2, 0.03);
  for (let i = 50; i < 57; i++) if (q(i, 5) < 0.7) settle('bush', i, 0.6 + 32 * q(i, 4) ** 1.5, 0.8 + 0.9 * q(i, 7), 0.06);
  for (let i = 60; i < 63; i++) if (q(i, 5) < 0.6) settle('stone', i, 0.3 + 22 * q(i, 4) ** 1.5, 0.35 + 0.8 * q(i, 7) ** 2, 0.04);
  // fleurs : des massifs d'une seule couleur
  for (let k = 0; k < 4; k++) {
    if (q(70 + k, 5) > 0.75) continue;
    const at = q(70 + k, 1) * CHUNK, off = 0.4 + 9 * q(70 + k, 4) ** 1.5, sign = side(70 + k), tag = 1 + Math.floor(q(70 + k, 3) * 97), before = out.length;
    for (let i = 0; i < 9; i++) settle('flower', 1000 + k * 20 + i, off + q(1000 + k * 20 + i, 4) * 3, 0.55 + 0.4 * q(1000 + k * 20 + i, 7), 0.02, sign, Math.min(CHUNK - 0.01, Math.max(0, at + (q(1000 + k * 20 + i, 1) - 0.5) * 6)));
    for (let i = before; i < out.length; i++) out[i].tag = tag;
  }
  for (let i = 100; i < 146; i++) settle('tuft', i, 24 * q(i, 4) ** 1.8, 0.28 + 0.25 * q(i, 7), 0.05);
  // ciel : nuages au loin, une montgolfière de temps en temps
  for (let i = 200; i < 203; i++) if (q(i, 5) < 0.75) out.push({ kind: 'cloud', lat: side(i) * (30 + 210 * q(i, 4)), s: q(i, 1) * CHUNK, y: 48 + 50 * q(i, 7), size: 13 + 15 * q(i, 6), yaw: (q(i, 2) - 0.5) * 0.7, tag: i });
  if (((index % 48) + 48) % 4 === 1) out.push({ kind: 'balloon', lat: side(210) * (34 + 60 * q(210, 4)), s: q(210, 1) * CHUNK, y: 24 + 22 * q(210, 7), size: 13, yaw: q(210, 2) * 6.28, tag: 1 + Math.floor(q(210, 3) * 97) });
  return out;
}

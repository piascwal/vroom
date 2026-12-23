// Relief, bois et balises du bord de route, scène Nuit. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type GlowSpot, type PlantSpot, type SolidSpot } from '../road-scene';

/** Demi-largeur dégagée : chaussée et accotement, sans aucun relief. */
export const ROAD_CLEAR = 4.45;

/** Rang des variétés dans `SceneSpec.plants`. */
export const Variant = { Fir: 0, Oak: 2, Shrub: 4 } as const;

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), e = a - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  const ditch = -0.30 * smoothstep(0.8, 2.4, e) * (1 - smoothstep(3.0, 5.2, e));
  const lumps = 0.12 * smoothstep(0.2, 1.5, e) * (noise2(lat / 1.7, s / 1.7, 7) - 0.4);
  const swell = smoothstep(4, 40, e) * (fbm2(lat / 60, s / 60, 2, 11) - 0.42) * 5;
  const hills = smoothstep(40, 300, a) * (fbm2(lat / 210 + 4, s / 210, 2, 23) - 0.28) * 34;
  return -0.12 + 0.12 * smoothstep(0, 0.5, e) + ditch + lumps + swell + hills;
}

/** Densité des bois, 0 (prairie) à 1. */
export function woods(lat: number, s: number): number {
  const a = Math.abs(lat);
  return smoothstep(0.47, 0.60, fbm2(lat / 82 + (lat < 0 ? 5 : 0), s / 82, 3, 61) + 0.06 * smoothstep(30, 120, a)) * smoothstep(9, 15, a);
}

const mirror = (q: number): number => (q < 0.5 ? -1 : 1);
const GRID = 6.4, REACH = 290;

export function plantsOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [], origin = index * CHUNK;
  const add = (lat: number, s: number, h: number, variant: number, a: number, b: number): void => {
    out.push({ lat, s, h, variant, y: groundHeight(lat, origin + s) - 0.02 * h, mirror: mirror(hash2(a, b, 7)), tone: hash2(a, b, 8) });
  };
  const cols = Math.floor(REACH / GRID);
  for (let r = 0; r < CHUNK / GRID; r++) for (let c = -cols; c <= cols; c++) {
    const id = index * (CHUNK / GRID) + r;
    const lat = (c + 0.1 + 0.8 * hash2(c, id, 1)) * GRID, s = (r + 0.1 + 0.8 * hash2(c, id, 2)) * GRID;
    if (Math.abs(lat) < 8.5) continue;
    if (hash2(c, id, 3) > Math.max(0.6 * woods(lat, origin + s), 0.028)) continue;
    // sapins et chênes se partagent les bois par plages
    const oak = hash2(c, id, 4) < smoothstep(0.38, 0.62, fbm2(lat / 45, (origin + s) / 45, 2, 81));
    if (oak) add(lat, s, 7 + 6 * hash2(c, id, 5), Variant.Oak + Math.floor(hash2(c, id, 6) * 2), c, id);
    else add(lat, s, 8 + 10 * hash2(c, id, 5), Variant.Fir + Math.floor(hash2(c, id, 6) * 2), c, id);
  }
  // buissons, plus nombreux près de la route
  for (let k = 0; k < 18; k++) {
    const id = index * 18 + k, q = hash2(id, 1, 51);
    add(mirror(hash2(id, 2, 51)) * (7.8 + 60 * q * q), hash2(id, 3, 51) * CHUNK, 0.8 + 1.7 * hash2(id, 4, 51) ** 2, Variant.Shrub, id, 5);
  }
  return out;
}

export function grassOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [];
  for (let k = 0; k < 1500; k++) {
    const q = hash2(k, index, 101), lat = mirror(hash2(k, index, 102)) * (4.8 + 1.6 * q + 20 * q * q * q), s = hash2(k, index, 103) * CHUNK, world = index * CHUNK + s;
    const patch = fbm2(lat / 7, world / 7, 2, 111), edge = smoothstep(4.8, 6.4, Math.abs(lat));
    const h = 0.16 + 0.42 * edge * smoothstep(0.25, 0.75, patch) + 0.30 * edge * hash2(k, index, 105) ** 2;
    out.push({ lat, s, h, y: groundHeight(lat, world) - 0.03, variant: 0, mirror: mirror(hash2(k, index, 106)), tone: 0.6 * patch + 0.4 * hash2(k, index, 107) });
  }
  return out;
}

/** Positions `every`, 2·`every`… (décalées de `phase`) qui tombent dans la tranche, relatives à son début. */
function* marks(index: number, every: number, phase: number): Generator<number> {
  for (let i = Math.ceil((index * CHUNK - phase) / every); i * every + phase < (index + 1) * CHUNK; i++) yield i * every + phase - index * CHUNK;
}

const POST_LAT = 5.0, POST_EVERY = 50, STUD_EVERY = 12, STUD_PHASE = 7.5;   // plots entre deux traits de l'axe

/** Balises de bord de route. */
export function postsOf(index: number): SolidSpot[] {
  return [...marks(index, POST_EVERY, 0)].flatMap(s => [-1, 1].map(side => ({ lat: side * POST_LAT, y: -0.02, s, size: 1, yaw: 0 })));
}

/** Plots rétroréfléchissants de l'axe. */
export function studsOf(index: number): SolidSpot[] {
  return [...marks(index, STUD_EVERY, STUD_PHASE)].map(s => ({ lat: 0, y: 0, s, size: 1, yaw: 0 }));
}

/** Ce que les phares allument : catadioptres blancs à gauche, orangés à droite, plots de l'axe. */
export function glowsOf(index: number): GlowSpot[] {
  return [
    ...postsOf(index).map(({ lat, s }): GlowSpot => ({ lat, s: s - 0.07, y: 0.82, size: 0.055, half: 110, tint: lat < 0 ? [0.95, 0.93, 0.85] : [1, 0.55, 0.14] })),
    ...studsOf(index).map(({ s }): GlowSpot => ({ lat: 0, s: s - 0.06, y: 0.025, size: 0.032, half: 70, tint: [1, 0.86, 0.60] })),
  ];
}

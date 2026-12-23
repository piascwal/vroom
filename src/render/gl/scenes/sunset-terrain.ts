// Relief, prés et arbres du bord de route, scène Coucher de soleil. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type PlantSpot, type SolidSpot } from '../road-scene';

/** Demi-largeur dégagée : chaussée et accotement, sans aucun relief. */
export const ROAD_CLEAR = 4.45;

/** Rang des variétés dans `SceneSpec.plants`. */
export const Variant = { Pine: 0, Cypress: 3, Shrub: 5 } as const;

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), e = a - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  const ditch = -0.34 * smoothstep(0.6, 2.2, e) * (1 - smoothstep(2.8, 5.0, e));
  const lumps = 0.10 * smoothstep(0.2, 1.5, e) * (noise2(lat / 1.7, s / 1.7, 7) - 0.4);
  const swell = smoothstep(4, 45, e) * (fbm2(lat / 75, s / 75, 2, 11) - 0.42) * 5.5;
  const hills = smoothstep(50, 320, a) * (fbm2(lat / 230, s / 230, 2, 23) - 0.30) * 30;
  return -0.12 + 0.12 * smoothstep(0, 0.5, e) + ditch + lumps + swell + hills;
}

/** Pré fauché : 0 (herbes hautes) à 1 (chaume ras, où l'on trouve les bottes). */
export function mown(lat: number, s: number): number {
  const a = Math.abs(lat);
  return smoothstep(0.49, 0.53, fbm2(lat / 130 + (lat < 0 ? 9 : 0), s / 130, 2, 61)) * smoothstep(8.6, 9.6, a);
}

const mirror = (q: number): number => (q < 0.5 ? -1 : 1);

export function plantsOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [], origin = index * CHUNK;
  const add = (lat: number, s: number, h: number, variant: number, a: number, b: number): void => {
    out.push({ lat, s, h, variant, y: groundHeight(lat, origin + s) - 0.02 * h, mirror: mirror(hash2(a, b, 7)), tone: hash2(a, b, 8) });
  };
  // pins : bosquets clairs dans les herbes, sujets isolés ailleurs
  const GRID = 10.667, rows = Math.round(CHUNK / GRID), cols = 26;
  for (let r = 0; r < rows; r++) for (let c = -cols; c <= cols; c++) {
    const id = index * rows + r;
    const lat = (c + 0.1 + 0.8 * hash2(c, id, 1)) * GRID, s = (r + 0.1 + 0.8 * hash2(c, id, 2)) * GRID;
    if (Math.abs(lat) < 9.5) continue;
    const grove = smoothstep(0.52, 0.66, fbm2(lat / 90 + 3, (origin + s) / 90, 2, 71)) * (1 - mown(lat, origin + s));
    if (hash2(c, id, 3) > 0.018 + 0.42 * grove) continue;
    add(lat, s, 8.5 + 5.5 * hash2(c, id, 4), Variant.Pine + Math.floor(hash2(c, id, 5) * 3), c, id);
  }
  // cyprès : de courtes files qui partent de la route vers les champs
  for (const side of [-1, 1]) {
    if (hash2(index, side, 31) > 0.46) continue;
    const count = 4 + Math.floor(hash2(index, side, 32) * 6), from = 10 + 26 * hash2(index, side, 33), step = 4.2 + 2 * hash2(index, side, 34);
    const s0 = (0.25 + 0.5 * hash2(index, side, 35)) * CHUNK, slant = (hash2(index, side, 36) - 0.5) * 0.9;
    for (let i = 0; i < count; i++) {
      const id = index * 40 + i, s = s0 + i * step * slant + (hash2(id, side, 37) - 0.5) * 0.8;
      if (s < 0 || s >= CHUNK || hash2(id, side, 38) < 0.12) continue;
      add(side * (from + i * step), s, 9 + 5 * hash2(id, side, 39), Variant.Cypress + Math.floor(hash2(id, side, 40) * 2), id, side);
    }
  }
  // buissons, plus nombreux près de la route
  for (let k = 0; k < 16; k++) {
    const id = index * 16 + k, q = hash2(id, 1, 51), side = mirror(hash2(id, 2, 51));
    const lat = side * (8.4 + 75 * q * q), s = hash2(id, 3, 51) * CHUNK;
    if (mown(lat, origin + s) > 0.3) continue;
    add(lat, s, 0.8 + 1.5 * hash2(id, 4, 51) ** 2, Variant.Shrub, id, 5);
  }
  return out;
}

export function balesOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let r = 0; r < 4; r++) for (let c = -8; c < 8; c++) {
    const id = index * 4 + r, lat = (c + 0.5) * 15 + (hash2(c, id, 91) - 0.5) * 8, s = (r + 0.2 + 0.6 * hash2(c, id, 92)) * CHUNK / 4;
    if (Math.abs(lat) < 11 || hash2(c, id, 93) > 0.42 || mown(lat, index * CHUNK + s) < 0.9) continue;
    out.push({ lat, s, size: 1, y: groundHeight(lat, index * CHUNK + s) - 0.04, yaw: 0.5 + (hash2(c, id, 94) - 0.5) * 1.3 });
  }
  return out;
}

/** Herbes du premier plan, serrées sur l'accotement, rases dans les prés fauchés. */
export function grassOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [];
  for (let k = 0; k < 1900; k++) {
    const q = hash2(k, index, 101), lat = mirror(hash2(k, index, 102)) * (4.75 + 1.4 * q + 24 * q * q * q), s = hash2(k, index, 103) * CHUNK;
    const world = index * CHUNK + s, short = mown(lat, world), patch = fbm2(lat / 7, world / 7, 2, 111);
    if (short > 0.5 && hash2(k, index, 104) < 0.7) continue;
    const edge = smoothstep(4.7, 6.2, Math.abs(lat));
    const h = (0.22 + 0.55 * edge * smoothstep(0.25, 0.75, patch) + 0.34 * edge * hash2(k, index, 105) ** 2) * (1 - 0.6 * short);
    out.push({ lat, s, h, y: groundHeight(lat, world) - 0.03, variant: 0, mirror: mirror(hash2(k, index, 106)), tone: 0.6 * patch + 0.4 * hash2(k, index, 107) });
  }
  return out;
}

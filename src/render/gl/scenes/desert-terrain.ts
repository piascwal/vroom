// Relief, cactus et rochers du bord de route, scène Désert. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type PlantSpot, type SolidSpot } from '../road-scene';

/** Demi-largeur dégagée : chaussée et accotement, sans aucun relief. */
export const ROAD_CLEAR = 4.45;

/** Rang des variétés dans `SceneSpec.plants`. */
export const Variant = { Saguaro: 0, Pear: 3, Scrub: 4 } as const;

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), e = a - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  const lumps = 0.16 * smoothstep(0.4, 2.5, e) * (fbm2(lat / 2.6, s / 2.6, 2, 7) - 0.45);
  const swell = smoothstep(4, 50, e) * (fbm2(lat / 80, s / 80, 2, 11) - 0.42) * 4.2;
  const hills = smoothstep(70, 340, a) * (fbm2(lat / 260, s / 260, 2, 23) - 0.34) * 22;
  return -0.12 + 0.12 * smoothstep(0, 0.5, e) - 0.16 * smoothstep(1, 3, e) * (1 - smoothstep(4, 7, e)) + lumps + swell + hills;
}

/** Lit de ruisseau à sec : 0 (sable nu et cailloux) à 1 (terre plus sombre, où pousse la broussaille). */
export function wash(lat: number, s: number): number {
  return smoothstep(0.46, 0.60, fbm2(lat / 55, s / 90, 3, 61)) * smoothstep(5.5, 9, Math.abs(lat));
}

const mirror = (q: number): number => (q < 0.5 ? -1 : 1);

export function plantsOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [], origin = index * CHUNK;
  const add = (lat: number, s: number, h: number, variant: number, a: number, b: number): void => {
    out.push({ lat, s, h, variant, y: groundHeight(lat, origin + s) - 0.02 * h, mirror: mirror(hash2(a, b, 7)), tone: hash2(a, b, 8) });
  };
  const GRID = 12.8, rows = CHUNK / GRID, cols = 17;
  for (let r = 0; r < rows; r++) for (let c = -cols; c <= cols; c++) {
    const id = index * rows + r, lat = (c + 0.1 + 0.8 * hash2(c, id, 1)) * GRID, s = (r + 0.1 + 0.8 * hash2(c, id, 2)) * GRID;
    if (Math.abs(lat) < 8.5) continue;
    const stand = smoothstep(0.42, 0.66, fbm2(lat / 100 + 2, (origin + s) / 100, 2, 71));
    if (hash2(c, id, 3) < 0.05 + 0.24 * stand) add(lat, s, 3.4 + 4.6 * hash2(c, id, 4), Variant.Saguaro + Math.floor(hash2(c, id, 5) * 3), c, id);
  }
  // broussailles, denses dans les lits à sec, et figuiers de Barbarie
  for (let k = 0; k < 130; k++) {
    const id = index * 130 + k, q = hash2(id, 1, 51), lat = mirror(hash2(id, 2, 51)) * (6.6 + 145 * q * q), s = hash2(id, 3, 51) * CHUNK;
    if (hash2(id, 6, 51) > 0.30 + 0.70 * wash(lat, origin + s)) continue;
    const pear = hash2(id, 5, 51) < 0.09 && Math.abs(lat) > 8;
    add(lat, s, pear ? 0.8 + 0.5 * hash2(id, 4, 51) : 0.35 + 0.95 * hash2(id, 4, 51) ** 2, pear ? Variant.Pear : Variant.Scrub, id, 5);
  }
  return out;
}

/** Touffes sèches, clairsemées. */
export function grassOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [];
  for (let k = 0; k < 520; k++) {
    const q = hash2(k, index, 101), lat = mirror(hash2(k, index, 102)) * (4.9 + 2.5 * q + 26 * q * q * q), s = hash2(k, index, 103) * CHUNK, world = index * CHUNK + s;
    const patch = fbm2(lat / 9, world / 9, 2, 111);
    if (patch < 0.40) continue;
    out.push({ lat, s, h: 0.14 + 0.34 * hash2(k, index, 105) * smoothstep(0.4, 0.7, patch), y: groundHeight(lat, world) - 0.03, variant: 0, mirror: mirror(hash2(k, index, 106)), tone: hash2(k, index, 107) });
  }
  return out;
}

/** Blocs de grès, groupés par deux à quatre. */
export function rocksOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let k = 0; k < 5; k++) {
    if (hash2(index, k, 80) > 0.62) continue;
    const q = hash2(index, k, 82), lat0 = mirror(hash2(index, k, 81)) * (13 + 75 * q * q), s0 = (0.1 + 0.8 * hash2(index, k, 83)) * CHUNK, big = 0.9 + 1.9 * hash2(index, k, 84);
    for (let i = 0; i < 2 + Math.floor(hash2(index, k, 85) * 3); i++) {
      const size = big * (i ? 0.30 + 0.45 * hash2(index * 9 + i, k, 86) : 1), a = hash2(index * 9 + i, k, 87) * 6.283, d = i ? big * 1.15 : 0;
      const lat = lat0 + Math.cos(a) * d, s = Math.min(CHUNK - 0.01, Math.max(0, s0 + Math.sin(a) * d));
      out.push({ lat, s, size, y: groundHeight(lat, index * CHUNK + s) + size * 0.10, yaw: hash2(index * 9 + i, k, 88) * 6.283 });
    }
  }
  return out;
}

export function pebblesOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let k = 0; k < 110; k++) {
    const q = hash2(index, k, 92), lat = mirror(hash2(index, k, 91)) * (4.9 + 24 * q * q), s = hash2(index, k, 93) * CHUNK, size = 0.035 + 0.16 * hash2(index, k, 94) ** 3;
    out.push({ lat, s, size, y: groundHeight(lat, index * CHUNK + s) + size * 0.2, yaw: noise2(k * 1.7, index, 95) * 12 });
  }
  return out;
}

export const POLE_EVERY = 48, POLE_LAT = 10.5;

/** Poteaux du téléphone, à droite ; les fils vont de chacun au suivant, tous au même niveau. */
export function polesOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let i = Math.ceil(index * CHUNK / POLE_EVERY); i * POLE_EVERY < (index + 1) * CHUNK; i++) out.push({ lat: POLE_LAT, y: 0, s: i * POLE_EVERY - index * CHUNK, size: 1, yaw: 0 });
  return out;
}

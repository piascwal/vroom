// Abords de la piste, scène Circuit. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type PlantSpot, type SolidSpot } from '../road-scene';

/** Demi-largeur dégagée : piste et vibreurs, sans aucun relief. */
export const ROAD_CLEAR = 4.45;
/** Mur de béton de part et d'autre, par panneaux de 12 m. */
export const WALL_LAT = 9.6, PANEL = 12;
const STAND_LAT = 34, BRAKE_EVERY = 640;

/** Rang des variétés dans `SceneSpec.plants`. */
export const Variant = { Poplar: 0, Tree: 2 } as const;

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), e = a - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  // plat jusqu'au mur, puis des talus doux pour le public
  const bank = smoothstep(14, 30, a) * (0.8 + 2.2 * noise2(s / 90, lat < 0 ? 3.3 : 8.1, 17));
  const hills = smoothstep(60, 300, a) * fbm2(lat / 190, s / 190, 2, 23) * 16;
  return -0.12 + 0.12 * smoothstep(0, 0.35, e) + bank + hills;
}

/** Herbe tondue ras (1) entre la piste et le mur, plus haute au-delà. */
export const mown = (lat: number): number => 1 - smoothstep(9.6, 10.5, Math.abs(lat));

const mirror = (q: number): number => (q < 0.5 ? -1 : 1);

/** Côté de la tribune de cette tranche : une tous les 256 m, à droite puis à gauche ; 0 : aucune. */
export function standSide(index: number): number {
  const k = ((index % 4) + 4) % 4;
  return k === 1 ? 1 : k === 3 ? -1 : 0;
}

export function plantsOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [], origin = index * CHUNK, GRID = 8;
  for (let r = 0; r < CHUNK / GRID; r++) for (let c = -26; c <= 26; c++) {
    const id = index * (CHUNK / GRID) + r, lat = (c + 0.1 + 0.8 * hash2(c, id, 1)) * GRID, s = (r + 0.1 + 0.8 * hash2(c, id, 2)) * GRID, a = Math.abs(lat);
    if (a < 15 || (a < STAND_LAT + 24 && Math.sign(lat) === standSide(index))) continue;
    const copse = smoothstep(0.48, 0.64, fbm2(lat / 60, (origin + s) / 60, 2, 71));
    if (hash2(c, id, 3) > 0.05 + 0.45 * copse) continue;
    const poplar = hash2(c, id, 4) < 0.42, h = poplar ? 13 + 7 * hash2(c, id, 5) : 7 + 5 * hash2(c, id, 5);
    out.push({ lat, s, h, y: groundHeight(lat, origin + s) - 0.02 * h, variant: (poplar ? Variant.Poplar : Variant.Tree) + Math.floor(hash2(c, id, 6) * 2),
      mirror: mirror(hash2(c, id, 7)), tone: hash2(c, id, 8) });
  }
  return out;
}

/** Touffes oubliées par la tondeuse au pied du mur, herbe plus haute au-delà. */
export function grassOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [];
  for (let k = 0; k < 900; k++) {
    const q = hash2(k, index, 101), side = mirror(hash2(k, index, 102)), s = hash2(k, index, 103) * CHUNK, beyond = hash2(k, index, 104) < 0.6;
    const lat = side * (beyond ? 9.95 + 12 * q * q : 9.02 + 0.38 * q), h = beyond ? 0.20 + 0.35 * hash2(k, index, 105) : 0.07 + 0.14 * hash2(k, index, 105);
    out.push({ lat, s, h, y: groundHeight(lat, index * CHUNK + s) - 0.01, variant: 0, mirror: mirror(hash2(k, index, 106)), tone: hash2(k, index, 107) });
  }
  return out;
}

/** Objets posés tous les `every` mètres, tournés vers la piste (géométrie écrite pour le côté droit). */
function alongside(index: number, every: number, phase: number, lat: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let i = Math.ceil((index * CHUNK - phase) / every); i * every + phase < (index + 1) * CHUNK; i++) {
    for (const side of [-1, 1]) out.push({ lat: side * lat, y: 0, s: i * every + phase - index * CHUNK, size: 1, yaw: side < 0 ? Math.PI : 0 });
  }
  return out;
}

export const wallsOf = (index: number): SolidSpot[] => alongside(index, PANEL, PANEL / 2, WALL_LAT);

/** Piles de pneus contre le mur ; `tag` : habillage (0 : noir, 1 : rouge et blanc). */
export function tyresOf(index: number): SolidSpot[] {
  return [-1, 1].flatMap(side => [0, 1].flatMap(k => {
    if (hash2(index * 2 + k, side, 201) > 0.55) return [];
    const s = (k + 0.15 + 0.6 * hash2(index * 2 + k, side, 202)) * CHUNK / 2;
    return [0, 1].filter(i => !i || hash2(index * 2 + k, side, 203) < 0.6).map(i => ({ lat: side * 9.02, y: 0, s: s + i * 4.1, size: 1, yaw: side < 0 ? Math.PI : 0, tag: hash2(index * 2 + k, side, 204) < 0.5 ? 1 : 0 }));
  }));
}

/** Postes de commissaires, un tous les 128 m environ. */
export function marshalsOf(index: number): SolidSpot[] {
  if (index % 2) return [];
  const side = mirror(hash2(index, 1, 211));
  return [{ lat: side * 10.9, y: 0, s: 6 + 50 * hash2(index, 2, 211), size: 1, yaw: 0 }];
}

/** Panneaux 300, 200, 100 avant chaque freinage ; `tag` : les centaines. */
export function boardsOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let n = Math.floor(index * CHUNK / BRAKE_EVERY) - 1; n <= Math.floor((index + 1) * CHUNK / BRAKE_EVERY); n++) for (const tag of [3, 2, 1]) {
    const s = n * BRAKE_EVERY + 520 - tag * 100 - index * CHUNK;
    if (s >= 0 && s < CHUNK) out.push({ lat: 6.9, y: 0, s, size: 1, yaw: 0, tag });
  }
  return out;
}

export function towersOf(index: number): SolidSpot[] {
  const side = index % 2 ? 1 : -1, lat = side * (17 + 5 * hash2(index, 1, 221));
  if (standSide(index) === side || hash2(index, 2, 221) > 0.75) return [];
  return [{ lat, y: groundHeight(lat, index * CHUNK + 20) - 0.3, s: 20, size: 1, yaw: 0 }];
}

export function standsOf(index: number): SolidSpot[] {
  const side = standSide(index);
  return side ? [{ lat: side * STAND_LAT, y: 1.2, s: CHUNK / 2, size: 1, yaw: side < 0 ? Math.PI : 0 }] : [];
}

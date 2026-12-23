// Relief et forêt du bord de route, scène Montagne. Calcul pur, sans WebGL.
//
// Repère du monde : `lat` en mètres depuis l'axe de la route (positif à droite), `s` en mètres
// le long de la route. La route est plate et droite ; c'est ce qui l'entoure qui a du relief.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type PlantSpot, type SolidSpot } from '../road-scene';

/** Demi-largeur dégagée : chaussée et accotement, sans aucun relief. */
export const ROAD_CLEAR = 4.45;

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), side = lat < 0 ? 0 : 1;
  const e = a - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  // bourrelet laissé par le chasse-neige, irrégulier
  const lump = 0.35 + 0.75 * noise2(s / 3.1, side, 3) + 0.35 * noise2(s / 0.9, a * 2, 5);
  const bank = 0.62 * lump * smoothstep(0, 1.1, e) * (1 - 0.75 * smoothstep(1.3, 4.2, e));
  const meadow = smoothstep(1, 14, e) * ((fbm2(lat / 21, s / 21, 3, 11) - 0.45) * 2.6);
  // le versant commence plus ou moins près et monte plus ou moins fort selon l'endroit
  const start = 9 + 46 * noise2(s / 210, side * 7.3, 21);
  const grade = 0.10 + (side ? 0.24 : 0.34) * noise2(s / 330, side * 3.1, 31);
  const up = Math.max(0, a - start);
  const slope = grade * (up * up) / (up + 26);
  const relief = up * 0.10 * (fbm2(lat / 60, s / 60, 3, 41) - 0.5) * 2;
  return -0.12 + 0.12 * smoothstep(0, 0.5, e) + bank + meadow + slope * (1 - smoothstep(150, 520, a) * 0.45) + relief;
}

/** Densité de la forêt, 0 (prairie) à 1 (futaie). */
export function forestDensity(lat: number, s: number): number {
  const a = Math.abs(lat);
  if (a < 8.5) return 0;
  const n = fbm2(lat / 74 + 5, s / 74, 3, 61);
  return smoothstep(0.41, 0.56, n + 0.10 * smoothstep(20, 90, a)) * smoothstep(8.5, 14, a);
}

const GRID = 5.6, REACH = 330;

/** Les sapins de la tranche `index`. `s` est relatif au début de la tranche. */
export function treesOf(index: number, variants: number): PlantSpot[] {
  const out: PlantSpot[] = [];
  const rows = Math.round(CHUNK / GRID), step = CHUNK / rows, cols = Math.floor(REACH / GRID);
  for (let r = 0; r < rows; r++) for (let c = -cols; c <= cols; c++) {
    const id = index * rows + r;
    const lat = (c + 0.15 + 0.7 * hash2(c, id, 1)) * GRID, s = (r + 0.1 + 0.8 * hash2(c, id, 2)) * step;
    const world = index * CHUNK + s;
    const d = forestDensity(lat, world);
    // quelques sujets isolés dans les prairies, le reste en massifs
    const chance = Math.max(d * 0.72, Math.abs(lat) > 7.5 ? 0.045 : 0);
    if (hash2(c, id, 3) > chance) continue;
    const young = hash2(c, id, 4) < 0.24;
    const h = young ? 3 + 4 * hash2(c, id, 5) : 9 + 10 * hash2(c, id, 5);
    out.push({ lat, s, h, y: groundHeight(lat, world) - 0.15,
      variant: Math.floor(hash2(c, id, 6) * variants), mirror: hash2(c, id, 7) < 0.5 ? -1 : 1, tone: hash2(c, id, 8) });
  }
  return out;
}

export function rocksOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let k = 0; k < 7; k++) {
    const side = hash2(index, k, 81) < 0.5 ? -1 : 1, q = hash2(index, k, 82);
    const lat = side * (8 + q * q * 60), s = hash2(index, k, 83) * CHUNK, size = 0.5 + 1.5 * hash2(index, k, 84) ** 2;
    out.push({ lat, s, size, y: groundHeight(lat, index * CHUNK + s) - size * 0.25, yaw: hash2(index, k, 85) * 6.283 });
  }
  return out;
}

/** Jalons à neige, tous les 40 m des deux côtés. */
export function polesOf(index: number): SolidSpot[] {
  const out: SolidSpot[] = [];
  for (let i = Math.ceil(index * CHUNK / 40); i * 40 < (index + 1) * CHUNK; i++) {
    for (const side of [-1, 1]) out.push({ lat: side * 4.95, y: 0, s: i * 40 - index * CHUNK, size: 1, yaw: 0 });
  }
  return out;
}

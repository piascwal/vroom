// Voie rapide sur viaduc et immeubles, scène Ville. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { PLANS, heightOf } from '../buildings';
import { hash2, smoothstep } from '../noise';
import { CHUNK, type GlowSpot, type SolidSpot } from '../road-scene';

/** Parapets de béton ; la ville est en contrebas, `STREET` mètres sous la chaussée. */
export const WALL_LAT = 5.3, PANEL = 8, STREET = -9;
/** Lampadaires tous les 32 m de chaque côté, en quinconce ; lampe à 9,7 m, 2 m vers la route. */
export const LAMP_EVERY = 32, LAMP_LAT = 3.3, LAMP_Y = 9.7;
const GANTRY_EVERY = 512, GANTRY_PHASE = 180;
/** Hauteur des immeubles, une par géométrie (voir buildings.ts). */
export const TOWERS = PLANS.map(heightOf);

export function groundHeight(lat: number): number {
  const e = Math.abs(lat) - 4.45;
  return e <= 0 ? -0.12 : -0.12 + 0.12 * smoothstep(0, 0.4, e) + STREET * smoothstep(1.3, 1.6, e);
}

function* marks(index: number, every: number, phase: number): Generator<number> {
  for (let i = Math.ceil((index * CHUNK - phase) / every); i * every + phase < (index + 1) * CHUNK; i++) yield i * every + phase - index * CHUNK;
}

export const wallsOf = (index: number): SolidSpot[] =>
  [...marks(index, PANEL, PANEL / 2)].flatMap(s => [-1, 1].map(side => ({ lat: side * WALL_LAT, y: 0, s, size: 1, yaw: side < 0 ? Math.PI : 0 })));

/** Mâts : à droite aux multiples de 32 m, à gauche 16 m plus loin. La géométrie penche vers -x. */
export const lampsOf = (index: number): SolidSpot[] =>
  [1, -1].flatMap(side => [...marks(index, LAMP_EVERY, side > 0 ? 0 : LAMP_EVERY / 2)].map(s => ({ lat: side * WALL_LAT, y: 0, s, size: 1, yaw: side < 0 ? Math.PI : 0 })));

export const gantriesOf = (index: number): SolidSpot[] => [...marks(index, GANTRY_EVERY, GANTRY_PHASE)].map(s => ({ lat: 0, y: 0, s, size: 1, yaw: 0 }));

/** Tous les immeubles de la tranche ; `kind` : rang dans TOWERS, `tag` : graine des fenêtres. */
export function towersOf(index: number): (SolidSpot & { kind: number })[] {
  const out: (SolidSpot & { kind: number })[] = [];
  const add = (row: number, r: number, side: number, near: number, spread: number, size: number, kinds: number[], share: number): void => {
    const id = index * 2 + r, key = row * 2 + (side > 0 ? 1 : 0), q = (k: number): number => hash2(id, key, k);
    if (q(301) > share) return;
    const kind = kinds[Math.floor(q(302) * kinds.length)];
    out.push({ lat: side * (near + spread * q(303)), y: STREET, s: (r + 0.5) * CHUNK / 2 + (q(304) - 0.5) * 6, size: size * (0.88 + 0.24 * q(305)), yaw: q(306) < 0.5 ? 0 : Math.PI, tag: 1 + Math.floor(q(307) * 97), kind });
  };
  for (const side of [-1, 1]) for (const r of [0, 1]) {
    add(0, r, side, 28, 9, 0.85, [0, 1, 3], 0.66);
    add(1, r, side, 66, 26, 1, [0, 1, 2, 3, 4], 0.80);
    add(2, r, side, 135, 60, 1.25, [1, 2, 4, 5], 0.75);
    add(3, r, side, 245, 120, 1.5, [2, 4, 5], 0.6);
  }
  return out;
}

export function glowsOf(index: number): GlowSpot[] {
  return [
    ...lampsOf(index).map(({ lat, s }): GlowSpot => ({ lat: Math.sign(lat) * LAMP_LAT, y: LAMP_Y - 0.08, s, size: 0.17, half: 260, tint: [1, 0.74, 0.42] })),
    // feux d'obstacle sur les plus hautes tours
    ...towersOf(index).filter(t => t.kind >= 4).map(({ lat, s, size, kind }): GlowSpot => ({ lat, s, y: STREET + (TOWERS[kind] + 7) * size, size: 0.5, half: 900, tint: [1, 0.10, 0.06] })),
  ];
}

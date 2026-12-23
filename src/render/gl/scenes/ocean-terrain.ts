// Fond marin : dunes de sable, récifs, forêts de varech et animaux. Calcul pur, sans WebGL.
// Mêmes repères que mountain-terrain.ts : `lat` depuis l'axe de la route, `s` le long de la route.
import { fbm2, hash2, noise2, smoothstep } from '../noise';
import { CHUNK, type PlantSpot, type SolidSpot } from '../road-scene';

export const ROAD_CLEAR = 4.45;

export function groundHeight(lat: number, s: number): number {
  const a = Math.abs(lat), e = a - ROAD_CLEAR;
  if (e <= 0) return -0.12;
  const dunes = smoothstep(0.5, 7, e) * (0.75 * noise2(lat / 9 + s / 40, s / 13, 7) + 0.16 * noise2(lat / 2.6, s / 3.4, 9) - 0.12);
  const banks = smoothstep(8, 46, e) * (fbm2(lat / 46 + (lat < 0 ? 7 : 0), s / 52, 3, 11) - 0.32) * 15;
  return -0.12 + 0.12 * smoothstep(0, 0.6, e) + Math.max(-0.1, dunes) + Math.max(-1.5, banks);
}

/** Récif : 0 sur le sable, 1 sur la roche couverte de coraux. */
export function reef(lat: number, s: number): number {
  return smoothstep(0.42, 0.55, fbm2(lat / 26 + (lat < 0 ? 9 : 0), s / 30, 3, 61)) * smoothstep(5.8, 8.5, Math.abs(lat));
}

/** Rang de chaque sorte d'objet, dans l'ordre de ocean.ts et de `uKind` (ocean-look.ts). */
export const KINDS = ['rock', 'brain', 'staghorn', 'sponge', 'fan', 'table', 'fish', 'turtle', 'manta', 'jelly'] as const;
export type Kind = typeof KINDS[number];
/** Rayon du cercle parcouru par les animaux, en mètres. */
export const SWIM: Partial<Record<Kind, number>> = { fish: 9, turtle: 13, manta: 24, jelly: 1.5 };
/** Au-dessus de la route, aucun animal ne descend sous cette hauteur. */
export const OVER_ROAD = 5;

export interface Thing extends SolidSpot { kind: Kind }

export function thingsOf(index: number): Thing[] {
  const out: Thing[] = [], origin = index * CHUNK;
  const q = (i: number, k: number): number => hash2(index, i, 400 + k);
  const side = (i: number): number => (q(i, 0) < 0.5 ? -1 : 1);
  // les gorgones, plates, se présentent de face à qui arrive par la route
  const settle = (kind: Kind, i: number, lat: number, size: number, sink: number): void => {
    const s = q(i, 1) * CHUNK;
    out.push({ kind, lat, s, y: groundHeight(lat, origin + s) - sink * size, size, yaw: kind === 'fan' ? (q(i, 2) - 0.5) * 1.3 : q(i, 2) * Math.PI * 2, tag: 1 + Math.floor(q(i, 3) * 97) });
  };
  for (let i = 0; i < 9; i++) {
    const size = 0.5 + 2.6 * q(i, 4) ** 2.5;
    settle('rock', i, side(i) * (6.4 + size * 1.5 + 48 * q(i, 5) ** 1.5), size, 0.25);
  }
  // coraux : par massifs, là où affleure le récif
  const corals: [Kind, number, number][] = [['brain', 0.35, 1.0], ['staghorn', 0.7, 1.0], ['sponge', 0.6, 0.9], ['fan', 0.9, 1.1], ['table', 0.8, 1.3]];
  for (let i = 20; i < 118; i++) {
    const lat = side(i) * (6.4 + 30 * q(i, 5) ** 1.8);
    if (q(i, 6) > 0.10 + 0.85 * reef(lat, origin + q(i, 1) * CHUNK)) continue;
    const [kind, low, more] = corals[Math.floor(q(i, 7) * corals.length)], size = low + more * q(i, 4) ** 2;
    settle(kind, i, Math.sign(lat) * Math.max(Math.abs(lat), 6 + size), size, 0.08);
  }
  // animaux : un cercle entier hors de la route, ou bien au-dessus d'elle
  const swimmer = (kind: Kind, i: number, lat: number, s: number, high: number, size: number, tag: number): void => {
    const reachesRoad = Math.abs(lat) - SWIM[kind]! - size < ROAD_CLEAR + 1.5;
    out.push({ kind, lat, s, y: Math.max(high, reachesRoad ? OVER_ROAD + 1.3 : 0), size, yaw: 0, tag });
  };
  for (let i = 120; i < 123; i++) if (q(i, 8) < 0.72) {
    const lat = side(i) * (6 + 24 * q(i, 5)), s = q(i, 1) * CHUNK, high = 3.2 + 5 * q(i, 4), tag = 1 + Math.floor(q(i, 3) * 97);
    const count = 10 + Math.floor(20 * q(i, 6)), size = 0.32 + 0.35 * q(i, 7);
    for (let k = 0; k < count; k++) {
      const r = (n: number): number => hash2(index * 64 + i, k, 450 + n) - 0.5;
      swimmer('fish', i, lat + r(1) * 5, s + r(2) * 6, high + r(3) * 2.4 + 1.2, size * (1 + 0.3 * r(4)), tag);
    }
  }
  if (q(130, 8) < 0.30) swimmer('turtle', 130, side(130) * (10 + 14 * q(130, 5)), q(130, 1) * CHUNK, 4 + 4 * q(130, 4), 1.0, 1 + Math.floor(q(130, 3) * 97));
  if (q(131, 8) < 0.26) swimmer('manta', 131, side(131) * (6 + 30 * q(131, 5)), q(131, 1) * CHUNK, 9 + 5 * q(131, 4), 1.7, 1 + Math.floor(q(131, 3) * 97));
  if (q(132, 8) < 0.42) for (let k = 0; k < 6; k++) {
    const r = (n: number): number => hash2(index, k, 470 + n);
    swimmer('jelly', 132, side(132) * (10 + 16 * r(1)), q(132, 1) * 44 + 18 * r(2), 4.5 + 6 * r(3), 0.45 + 0.6 * r(4), 1 + Math.floor(r(5) * 97));
  }
  return out;
}

const mirror = (v: number): number => (v < 0.5 ? -1 : 1);

/** Varech : des bosquets denses sur les pentes, hors du récif. */
export function plantsOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [], GRID = 3.2, origin = index * CHUNK;
  for (let r = 0; r < CHUNK / GRID; r++) for (let c = -30; c <= 30; c++) {
    const id = index * (CHUNK / GRID) + r, lat = (c + 0.1 + 0.8 * hash2(c, id, 1)) * GRID, s = (r + 0.1 + 0.8 * hash2(c, id, 2)) * GRID;
    if (Math.abs(lat) < 8.5) continue;
    const grove = smoothstep(0.52, 0.64, fbm2(lat / 34 + (lat < 0 ? 3 : 0), (origin + s) / 34, 2, 81)) * (1 - 0.8 * reef(lat, origin + s));
    if (hash2(c, id, 3) > 0.62 * grove + 0.006) continue;
    out.push({ lat, s, h: 5 + 7.5 * hash2(c, id, 5), y: groundHeight(lat, origin + s) - 0.1, variant: Math.floor(hash2(c, id, 6) * 2), mirror: mirror(hash2(c, id, 7)), tone: hash2(c, id, 8) });
  }
  return out;
}

/** Herbier : posidonies en plaques sur le sable. */
export function grassOf(index: number): PlantSpot[] {
  const out: PlantSpot[] = [];
  for (let k = 0; k < 1500; k++) {
    const q = hash2(k, index, 101), lat = mirror(hash2(k, index, 102)) * (5.6 + 22 * q * q), s = hash2(k, index, 103) * CHUNK, world = index * CHUNK + s;
    const patch = smoothstep(0.50, 0.66, fbm2(lat / 9, world / 9, 2, 111));
    if (hash2(k, index, 104) > patch) continue;
    out.push({ lat, s, h: 0.30 + 0.55 * hash2(k, index, 105) * patch, y: groundHeight(lat, world) - 0.04, variant: 0, mirror: mirror(hash2(k, index, 106)), tone: hash2(k, index, 107) });
  }
  return out;
}

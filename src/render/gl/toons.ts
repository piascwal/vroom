// Géométries du monde Cartoon : volumes ronds et lisses, faits pour être cernés d'un trait.
// Comme dans voxels.ts, la longueur de la normale porte le numéro de matière (voir MATTER).
import { seededRandom } from '../../audio/engine-wave';
import { bar, blob, type P3 } from './solids';

export const MATTER = { bark: 1, leaf: 2, stem: 3, petal: 4, heart: 5, cap: 6, flesh: 7 } as const;
type Matter = typeof MATTER[keyof typeof MATTER];

const paint = (mesh: ArrayLike<number>, matter: Matter): Float32Array => Float32Array.from(mesh, (v, i) => (i % 6 > 2 ? v * matter : v));
const join = (...parts: Float32Array[]): Float32Array => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; } return out; };
const ball = ([x, y, z]: P3, [a, b, c]: P3, n = 9, m = 14): Float32Array => blob(n, m, d => [x + d[0] * a, y + d[1] * b, z + d[2] * c]);
/** Tronc évasé au pied, fermé en haut. */
const trunk = (height: number, r: number): Float32Array => blob(8, 9, d => { const t = (d[1] + 1) / 2, q = Math.hypot(d[0], d[2]) || 1, w = r * (0.75 + 0.9 * (1 - t) ** 5) * Math.min(1, q * 3); return [d[0] / q * w, t * height, d[2] / q * w]; });

/** Arbre en boules, haut d'une unité. */
export function puffTree(seed: number): Float32Array {
  const rnd = seededRandom(400 + seed), parts = [paint(trunk(0.55, 0.055), MATTER.bark), paint(ball([0, 0.68, 0], [0.30, 0.29, 0.30], 15, 24), MATTER.leaf)];
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + rnd(), r = 0.15 + 0.05 * rnd(); parts.push(paint(ball([Math.cos(a) * 0.23, 0.55 + 0.16 * rnd(), Math.sin(a) * 0.23], [r, r * 0.92, r], 11, 18), MATTER.leaf)); }
  return join(...parts);
}

/** Sapin de dessin animé : trois jupes rondes empilées. */
export function coneTree(): Float32Array {
  const skirt = (y: number, h: number, r: number): Float32Array => blob(12, 16, d => { const t = (d[1] + 1) / 2, q = Math.hypot(d[0], d[2]) || 1, w = r * (t < 0.12 ? 0.55 + 0.45 * Math.sqrt(t / 0.12) : (1 - (t - 0.12) / 0.88) ** 0.85) * Math.min(1, q * 2.2); return [d[0] / q * w, y + h * t, d[2] / q * w]; });
  return join(paint(trunk(0.3, 0.05), MATTER.bark), paint(skirt(0.16, 0.40, 0.27), MATTER.leaf), paint(skirt(0.38, 0.36, 0.215), MATTER.leaf), paint(skirt(0.60, 0.40, 0.155), MATTER.leaf));
}

/** Arbre en œuf, haut et mince. */
export const eggTree = (): Float32Array => join(paint(trunk(0.4, 0.04), MATTER.bark), paint(blob(14, 16, d => { const w = 0.19 * (1 - 0.28 * d[1]); return [d[0] * w, 0.62 + d[1] * 0.38, d[2] * w]; }), MATTER.leaf));

export const bushMesh = (): Float32Array => join(...([[0, 0.34, 0, 0.44], [-0.48, 0.22, 0.05, 0.31], [0.50, 0.24, -0.04, 0.33], [0.12, 0.22, -0.34, 0.28]] as const).map(([x, y, z, r]) => paint(ball([x, y, z], [r, r * 0.95, r], 8, 14), MATTER.leaf)));

/** Champignon haut d'une unité : pied renflé, chapeau à pois (peints dans le shader). */
export function mushroomMesh(): Float32Array {
  const stalk = blob(10, 12, d => { const t = (d[1] + 1) / 2, q = Math.hypot(d[0], d[2]) || 1, w = (0.13 + 0.09 * (1 - t) ** 2) * Math.min(1, q * 2); return [d[0] / q * w, t * 0.62, d[2] / q * w]; });
  return join(paint(stalk, MATTER.flesh), paint(blob(13, 22, d => [d[0] * 0.46, 0.56 + (d[1] > 0 ? d[1] * 0.42 : d[1] * 0.10), d[2] * 0.46]), MATTER.cap));
}

/** Fleur haute d'une unité, tournée vers la route qui arrive (-z). */
export function flowerMesh(): Float32Array {
  const stem: number[] = []; bar(stem, [0, 0, 0], [0.02, 0.78, 0], 0.035, 0.03, 5);
  const parts = [paint(stem, MATTER.stem), paint(ball([0.02, 0.78, -0.06], [0.11, 0.11, 0.07], 6, 9), MATTER.heart)];
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.3, c = Math.cos(a), s = Math.sin(a); parts.push(paint(blob(5, 8, d => { const u = d[0] * 0.135, v = d[1] * 0.095; return [0.02 + c * (0.19 + u) - s * v, 0.78 + s * (0.19 + u) + c * v, d[2] * 0.03]; }), MATTER.petal)); }
  for (const s of [-1, 1]) parts.push(paint(blob(5, 8, d => [s * (0.13 + d[0] * 0.13), 0.20 + d[1] * 0.045 + (0.13 + d[0] * 0.13) * 0.5, d[2] * 0.05]), MATTER.stem));
  return join(...parts);
}

/** Touffe d'herbe : cinq grosses lames courbées. */
export function tuftMesh(): Float32Array {
  const blade = (x: number, lean: number, h: number): Float32Array => blob(6, 6, d => { const t = (d[1] + 1) / 2, w = 0.13 * (1 - t) ** 0.7, q = Math.hypot(d[0], d[2]) || 1; return [x + lean * t * t + d[0] / q * w * Math.min(1, q * 3), h * t, d[2] / q * w * 0.5 * Math.min(1, q * 3)]; });
  return paint(join(blade(0, 0.05, 1), blade(-0.2, -0.28, 0.78), blade(0.2, 0.32, 0.82), blade(-0.36, -0.42, 0.5), blade(0.38, 0.40, 0.52)), MATTER.stem);
}

export const stoneMesh = (): Float32Array => blob(10, 14, d => [d[0] * (1 + 0.12 * Math.sin(d[2] * 3)), Math.max(d[1], -0.25) * 0.68, d[2] * 0.85]);

/** Nuage à fond presque plat. */
export const cloudMesh = (): Float32Array => join(...([[0, 0.26, 0, 0.42], [-0.45, 0.14, 0.03, 0.30], [0.46, 0.16, -0.02, 0.32], [-0.80, 0.05, 0, 0.19], [0.82, 0.06, 0.02, 0.20], [0.18, 0.12, -0.20, 0.30]] as const)
  .map(([x, y, z, r]) => blob(10, 16, d => [x + d[0] * r, Math.max(y + d[1] * r, -0.06 + 0.05 * d[1]), z + d[2] * r * 0.8])));

/** Montgolfière : la nacelle est sous l'origine, le ballon au-dessus. */
export function balloonMesh(): Float32Array {
  const out: number[] = [], bag = blob(18, 24, d => { const t = d[1], w = t > 0 ? 1 : (1 - 0.75 * t * t * -t); return [d[0] * 0.5 * w, 0.75 + t * (t > 0 ? 0.5 : 0.62), d[2] * 0.5 * w]; });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bar(out, [x * 0.07, -0.1, z * 0.07], [x * 0.10, 0.22, z * 0.10], 0.006, 0.006, 4);
  const basket = blob(8, 12, d => { const q = Math.max(Math.abs(d[0]), Math.abs(d[2]), 0.45); return [d[0] / q * 0.10 * Math.min(1, Math.hypot(d[0], d[2]) * 2), -0.17 + d[1] * 0.085, d[2] / q * 0.10 * Math.min(1, Math.hypot(d[0], d[2]) * 2)]; });
  return join(bag, new Float32Array(out), basket);
}

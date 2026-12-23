// Feuillages en touffes : pins parasols, cyprès, buissons et herbes. Même format que plants.ts.
import { seededRandom } from '../../audio/engine-wave';
import { PLANT_FLOATS } from './plants';

type V = [number, number, number];
type Rnd = () => number;

/** Un quadrilatère de feuillage. `cell` : moitié de la texture, 0 pour les feuilles, 1 pour l'herbe. */
function card(out: number[], centre: V, right: V, up: V, normal: V, ao: [number, number], cell: number): void {
  const l = Math.hypot(...normal) || 1;
  const v = (a: number, b: number): void => {
    out.push(...centre.map((c, i) => c + right[i] * a + up[i] * b), ...normal.map(q => q / l),
      (cell + 0.5 + a * 0.49) / 2, b * 0.5 + 0.5, b < 0 ? ao[0] : ao[1]);
  };
  v(-1, -1); v(1, -1); v(1, 1); v(-1, -1); v(1, 1); v(-1, 1);
}

/** Une touffe de feuilles tournée à peu près vers l'extérieur, éclairée selon `normal`. */
function clump(out: number[], rnd: Rnd, p: V, normal: V, half: number, stretch: number, ao: number): void {
  const az = Math.atan2(normal[0], normal[2]) + (rnd() - 0.5) * 2.4, tilt = (rnd() - 0.5) * 1.1, roll = (rnd() - 0.5) * (stretch > 1 ? 0.5 : 6.2);
  const r0: V = [Math.cos(az), 0, -Math.sin(az)], u0: V = [Math.sin(az) * Math.sin(tilt), Math.cos(tilt), Math.cos(az) * Math.sin(tilt)];
  const c = Math.cos(roll), s = Math.sin(roll);
  const right = r0.map((v, i) => (v * c + u0[i] * s) * half) as V, up = r0.map((v, i) => (u0[i] * c - v * s) * half * stretch) as V;
  card(out, p, right, up, normal, [ao, ao], 0);
}

/** Tronçon de bois conique ; u > 1 signale l'écorce au shader. */
function limb(out: number[], a: V, b: V, ra: number, rb: number, ao: number): void {
  const N = 7, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
  const side = Math.abs(d[1]) > l * 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cross = (p: number[], q: number[]): number[] => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const x = cross(d, side), lx = Math.hypot(...x), y = cross(d, x), ly = Math.hypot(...y);
  const v = (p: V, r: number, i: number, end: number): void => {
    const t = i / N * Math.PI * 2, n = [0, 1, 2].map(k => x[k] / lx * Math.cos(t) + y[k] / ly * Math.sin(t));
    out.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, 2, end, ao);
  };
  for (let i = 0; i < N; i++) { v(a, ra, i, 0); v(a, ra, i + 1, 0); v(b, rb, i + 1, 1); v(a, ra, i, 0); v(b, rb, i + 1, 1); v(b, rb, i, 1); }
}

export const PINE_HALF_WIDTH = 0.36;

/** Pin parasol : tronc nu, charpentières en éventail, houppier large et plat fait de plusieurs dômes. */
export function pineGeometry(variant: number): Float32Array {
  const rnd = seededRandom(3301 + variant * 97), out: number[] = [];
  const lean = (rnd() - 0.5) * 0.09, leanZ = (rnd() - 0.5) * 0.06, fork = 0.56 + 0.06 * rnd();
  const knee: V = [lean * 0.35, fork * 0.5, leanZ * 0.4], top: V = [lean, fork, leanZ];
  limb(out, [0, 0, 0], knee, 0.021, 0.017, 0.75); limb(out, knee, top, 0.017, 0.014, 0.6);
  const domes: { c: V; r: number }[] = [{ c: [lean, 0.860, leanZ], r: 0.130 }];
  const count = 7 + Math.floor(rnd() * 2), wide = 0.165 + 0.03 * rnd();
  for (let i = 0; i < count; i++) {
    const a = (i + 0.7 * rnd()) / count * Math.PI * 2, d = wide * (0.72 + 0.45 * rnd());
    domes.push({ c: [lean + Math.cos(a) * d, 0.800 + 0.050 * rnd(), leanZ + Math.sin(a) * d], r: 0.088 + 0.035 * rnd() });
  }
  for (const { c, r } of domes) {
    const mid: V = [top[0] + (c[0] - top[0]) * 0.45, top[1] + (c[1] - top[1]) * 0.6, top[2] + (c[2] - top[2]) * 0.45];
    limb(out, top, mid, 0.009, 0.006, 0.5); limb(out, mid, [c[0], c[1] - r * 0.15, c[2]], 0.006, 0.003, 0.35);
    const n = Math.round(5200 * r * r + 14);
    for (let k = 0; k < n; k++) {
      // points répartis sur un dôme écrasé, le dessous plus clairsemé
      const u = rnd() * 1.18 - 0.18, a = rnd() * 6.283, q = Math.sqrt(Math.max(0, 1 - u * u)), deep = 0.66 + 0.46 * rnd();
      const dir: V = [Math.cos(a) * q, u, Math.sin(a) * q];
      const p: V = [c[0] + dir[0] * r * deep * 1.12, c[1] + dir[1] * r * deep * 0.95, c[2] + dir[2] * r * deep * 1.12];
      const out2: V = [dir[0] + (p[0] - lean) * 2.4, dir[1] * 1.3 + 0.15, dir[2] + (p[2] - leanZ) * 2.4];
      clump(out, rnd, p, out2, 0.028 + 0.017 * rnd(), 1, 0.30 + 0.70 * Math.max(0, u + 0.12) / 1.12 * (0.75 + 0.25 * rnd()));
    }
  }
  return new Float32Array(out);
}

export const CYPRESS_HALF_WIDTH = 0.10;

/** Cyprès : une flamme serrée, un peu irrégulière. */
export function cypressGeometry(variant: number): Float32Array {
  const rnd = seededRandom(5503 + variant * 71), out: number[] = [], girth = 0.056 + 0.012 * rnd(), turn = rnd() * 6.28;
  limb(out, [0, 0, 0], [0, 0.12, 0], 0.012, 0.011, 0.5);
  for (let k = 0; k < 420; k++) {
    const t = Math.pow(rnd(), 0.85), a = rnd() * 6.283;
    const profile = Math.pow(Math.min(1, t / 0.22), 0.55) * Math.pow(1 - t, 0.62) * 1.18;
    const lump = 0.86 + 0.20 * Math.sin(a * 2 + t * 17 + turn) + 0.12 * Math.sin(a * 3 - t * 31);
    const r = girth * profile * lump * (0.72 + 0.32 * rnd());
    const p: V = [Math.cos(a) * r, 0.045 + 0.915 * t, Math.sin(a) * r];
    clump(out, rnd, p, [Math.cos(a), 0.35, Math.sin(a)], 0.014 + 0.012 * rnd() * (1 - t * 0.6), 1.9, 0.42 + 0.58 * lump * (0.45 + 0.55 * t));
  }
  return new Float32Array(out);
}

export const POPLAR_HALF_WIDTH = 0.17;

/** Peuplier d'Italie : haute colonne de feuillage, plus large et plus lâche qu'un cyprès. */
export function poplarGeometry(variant: number): Float32Array {
  const rnd = seededRandom(6101 + variant * 71), out: number[] = [], girth = 0.105 + 0.015 * rnd(), turn = rnd() * 6.28;
  limb(out, [0, 0, 0], [0, 0.30, 0], 0.013, 0.010, 0.6);
  for (let k = 0; k < 620; k++) {
    const t = Math.pow(rnd(), 0.9), a = rnd() * 6.283, profile = Math.pow(Math.min(1, t / 0.30), 0.6) * Math.pow(1 - t, 0.55) * 1.25;
    const lump = 0.82 + 0.22 * Math.sin(a * 2 + t * 21 + turn) + 0.16 * Math.sin(a * 3 - t * 37 + turn), r = girth * profile * lump * (0.62 + 0.42 * rnd());
    const p: V = [Math.cos(a) * r, 0.09 + 0.87 * t, Math.sin(a) * r];
    clump(out, rnd, p, [Math.cos(a), 0.45, Math.sin(a)], 0.022 + 0.016 * rnd() * (1 - t * 0.5), 1.5, 0.30 + 0.70 * Math.min(1, lump * (r / (girth * profile + 0.001)) * 1.1));
  }
  return new Float32Array(out);
}

export const SHRUB_HALF_WIDTH = 0.80;

/** Buisson bas : quelques dômes posés au sol. */
export function shrubGeometry(variant: number): Float32Array {
  const rnd = seededRandom(7207 + variant * 53), out: number[] = [];
  const domes = Array.from({ length: 5 }, (_, i) => ({ x: i ? (rnd() - 0.5) * 0.8 : 0, z: i ? (rnd() - 0.5) * 0.6 : 0, r: i ? 0.24 + 0.14 * rnd() : 0.42 }));
  for (const { x, z, r } of domes) for (let k = 0; k < 620 * r * r + 18; k++) {
    const u = rnd(), a = rnd() * 6.283, q = Math.sqrt(1 - u * u), deep = 0.7 + 0.35 * rnd();
    const p: V = [x + Math.cos(a) * q * r * deep, u * r * deep * 1.9 + 0.06, z + Math.sin(a) * q * r * deep];
    clump(out, rnd, p, [Math.cos(a) * q + x, u + 0.1, Math.sin(a) * q + z], 0.075 + 0.05 * rnd(), 1, 0.25 + 0.75 * p[1]);
  }
  return new Float32Array(out);
}

export const OAK_HALF_WIDTH = 0.46;

/** Chêne : tronc court, houppier large et rond fait de dômes inégaux. */
export function oakGeometry(variant: number): Float32Array {
  const rnd = seededRandom(9109 + variant * 61), out: number[] = [], fork: V = [(rnd() - 0.5) * 0.04, 0.26, (rnd() - 0.5) * 0.04];
  limb(out, [0, 0, 0], fork, 0.034, 0.025, 0.6);
  const domes: { c: V; r: number }[] = [{ c: [0, 0.70, 0], r: 0.24 }];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + rnd() * 0.8, t = (i + rnd()) / 13, d = 0.27 * Math.sin(Math.PI * (0.30 + 0.62 * t)) * (0.85 + 0.3 * rnd());
    domes.push({ c: [Math.cos(a) * d, 0.40 + 0.42 * t, Math.sin(a) * d], r: 0.115 + 0.055 * rnd() });
  }
  for (const { c, r } of domes) {
    limb(out, fork, [c[0] * 0.8, c[1] - r * 0.3, c[2] * 0.8], 0.012, 0.003, 0.35);
    for (let k = 0; k < 2300 * r * r + 16; k++) {
      const u = rnd() * 1.7 - 0.7, a = rnd() * 6.283, q = Math.sqrt(1 - u * u), deep = 0.72 + 0.4 * rnd();
      const p: V = [c[0] + Math.cos(a) * q * r * deep, c[1] + u * r * deep * 0.9, c[2] + Math.sin(a) * q * r * deep];
      const n: V = [Math.cos(a) * q + p[0] * 2.2, u + (p[1] - 0.6) * 1.6, Math.sin(a) * q + p[2] * 2.2];
      clump(out, rnd, p, n, 0.034 + 0.022 * rnd(), 1, (0.25 + 0.75 * (u + 0.7) / 1.7) * (0.55 + 0.45 * Math.min(1, p[1] / 0.75)));
    }
  }
  return new Float32Array(out);
}

/** Déplace les coordonnées de texture vers une case d'un atlas ; l'écorce (u > 1) est laissée telle quelle. */
export function moveUv(geometry: Float32Array, u0: number, uSize: number, v0: number, vSize: number): Float32Array {
  for (let i = 6; i < geometry.length; i += PLANT_FLOATS) {
    if (geometry[i] > 1.5) continue;
    geometry[i] = u0 + geometry[i] * uSize; geometry[i + 1] = v0 + geometry[i + 1] * vSize;
  }
  return geometry;
}

/** Touffe d'herbe : trois plans croisés, bien plus large que haute. */
export function tuftGeometry(): Float32Array {
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = 0.35 + i / 3 * Math.PI, w = 0.75;
    card(out, [Math.cos(a + 1) * 0.12, 0.5, Math.sin(a + 1) * 0.12], [Math.cos(a) * w, 0, Math.sin(a) * w], [0, 0.5, 0], [0, 1, 0], [0.12, 1], 1);
  }
  return new Float32Array(out);
}

/** Deux motifs côte à côte : une touffe de feuilles et des herbes sèches. Rouge : clarté. */
export function foliageTexture(): HTMLCanvasElement {
  const cv = document.createElement('canvas'), N = 512;
  cv.width = N * 2; cv.height = N;
  const g = cv.getContext('2d')!, rnd = seededRandom(8181);
  const ink = (light: number): string => `rgb(${Math.round(Math.max(0, Math.min(1, light)) * 255)},0,0)`;
  g.lineCap = 'round';
  // feuilles : des bouquets d'aiguilles, les derniers peints sont les plus clairs
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283, d = Math.pow(rnd(), 0.6) * N * 0.38, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, light = 0.12 + 0.62 * i / 46;
    for (let k = 0; k < 15; k++) {
      const b = rnd() * 6.283, l = N * (0.04 + 0.075 * rnd());
      g.strokeStyle = ink(light + (rnd() - 0.5) * 0.35); g.lineWidth = 4 + 6 * rnd();
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l * 0.6, y + Math.sin(b) * l * 0.6, x + Math.cos(b + 0.3) * l, y + Math.sin(b + 0.3) * l); g.stroke();
    }
  }
  // herbes : des brins courbés, certains montés en épi
  g.save(); g.beginPath(); g.rect(N + 4, 0, N - 8, N); g.clip();
  for (let i = 0; i < 96; i++) {
    const x = N * (1.5 + (rnd() + rnd() - 1) * 0.44), tall = N * (0.16 + 0.80 * rnd()) * Math.pow(1 - Math.abs(x / N - 1.5) * 1.7, 0.8), bend = (rnd() - 0.5) * N * 0.34;
    const tx = x + bend, ty = N - tall, light = 0.25 + 0.7 * rnd();
    g.strokeStyle = ink(light); g.lineWidth = 3 + 3.5 * rnd();
    g.beginPath(); g.moveTo(x, N); g.quadraticCurveTo(x + bend * 0.15, N - tall * 0.6, tx, ty); g.stroke();
    if (rnd() < 0.42) {
      const ang = Math.atan2(bend * 0.85, tall * 0.4);
      g.fillStyle = ink(light + 0.15);
      g.beginPath(); g.ellipse(tx, ty + 6, 6 + 3 * rnd(), 20 + 14 * rnd(), ang, 0, 6.3); g.fill();
    }
  }
  g.restore();
  return cv;
}

// Géométries du fond marin : coraux, animaux (objets pleins, voir solids.ts) et varech (plante).
import { seededRandom } from '../../audio/engine-wave';
import { bar, blob, type P3 } from './solids';

const join = (...parts: ArrayLike<number>[]): Float32Array => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; } return out; };
const moved = (mesh: Float32Array, [x, y, z]: P3): Float32Array => mesh.map((v, i) => v + (i % 6 === 0 ? x : i % 6 === 1 ? y : i % 6 === 2 ? z : 0));
const wobble = (seed: number, amount: number) => (d: P3): number => 1 + amount * (Math.sin(d[0] * 3.1 + seed) * Math.cos(d[2] * 2.7 + seed * 1.7) + 0.6 * Math.sin(d[1] * 5.3 + d[0] * 4.1 + seed * 2.3) + 0.35 * Math.sin(d[2] * 9.1 + d[1] * 7.7 + seed));

export const rockMesh = (): Float32Array => { const w = wobble(1.3, 0.16); return blob(16, 24, d => [d[0] * w(d) * 1.25, d[1] * w(d) * 0.82, d[2] * w(d)]); };
export const brainMesh = (): Float32Array => { const w = wobble(4.1, 0.05); return blob(14, 24, d => [d[0] * w(d), Math.max(d[1], -0.2) * w(d) * 0.78, d[2] * w(d)]); };

/** Corail branchu ; `flat` : toutes les branches dans un même plan, comme une gorgone. */
export function branchMesh(flat: boolean): Float32Array {
  const out: number[] = [], rnd = seededRandom(flat ? 71 : 37);
  const grow = (from: P3, dir: P3, length: number, radius: number, depth: number): void => {
    const to = from.map((v, k) => v + dir[k] * length) as P3;
    bar(out, from, to, radius, radius * 0.74, depth > 1 ? 6 : 4);
    if (!depth) { out.push(...blob(3, 5, d => [to[0] + d[0] * radius * 0.8, to[1] + d[1] * radius * 0.8, to[2] + d[2] * radius * 0.8])); return; }
    const n = flat ? 2 + (rnd() < 0.55 ? 1 : 0) : 2 + (rnd() < 0.4 ? 1 : 0), turn = rnd() * 6.28;
    for (let k = 0; k < n; k++) {
      const spread = flat ? (k - (n - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.3 : 0.62 + 0.3 * rnd(), a = turn + k / n * 6.28;
      const d: P3 = flat ? [dir[0] * Math.cos(spread) - dir[1] * Math.sin(spread), dir[1] * Math.cos(spread) + dir[0] * Math.sin(spread), (rnd() - 0.5) * 0.12]
        : [dir[0] + Math.cos(a) * spread, dir[1] + 0.35, dir[2] + Math.sin(a) * spread];
      const l = Math.hypot(...d); grow(to, d.map(v => v / l) as P3, length * (0.74 + 0.16 * rnd()), radius * 0.74, depth - 1);
    }
  };
  if (flat) grow([0, 0, 0], [0, 1, 0], 0.26, 0.032, 5);
  else for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28 + rnd(), t = k ? 0.5 + 0.35 * rnd() : 0; grow([Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], [Math.cos(a) * t, Math.sqrt(1 - t * t), Math.sin(a) * t], 0.30, 0.055, 3); }
  return new Float32Array(out);
}

/** Bouquet d'éponges tubulaires, ouvertes en haut. */
export function spongeMesh(): Float32Array {
  const parts: Float32Array[] = [], rnd = seededRandom(53);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4, r = i ? 0.16 + 0.05 * i : 0, h = 0.45 + 0.75 * rnd(), w = 0.10 + 0.05 * rnd(), lean = 0.35 * r / 0.5;
    parts.push(blob(10, 10, d => {
      // parois jusqu'au bord, puis retour à l'intérieur du tube
      const t = Math.acos(Math.max(-1, Math.min(1, d[1]))) / Math.PI, f = Math.atan2(d[2], d[0]), inner = t < 0.3;
      const y = inner ? h * (0.55 + 0.45 * t / 0.3) : h * (1 - (t - 0.3) / 0.7), wide = inner ? w * 0.50 * Math.min(1, t / 0.08) : w * (0.85 + 0.2 * Math.sin(y * 9 + i));
      return [Math.cos(a) * (r + lean * y) + Math.cos(f) * wide, y, Math.sin(a) * (r + lean * y) + Math.sin(f) * wide];
    }));
  }
  return join(...parts);
}

/** Corail en table : un pied et des plateaux ondulés. */
export function tableMesh(): Float32Array {
  const out: number[] = [];
  bar(out, [0, -0.1, 0], [0, 0.55, 0], 0.16, 0.10, 8);
  const tray = (y: number, r: number, x: number, z: number, s: number): Float32Array => { const w = wobble(s, 0.07); return blob(10, 26, d => { const q = Math.hypot(d[0], d[2]) * w([d[0], 0, d[2]]); return [x + d[0] * r * w([d[0], 0, d[2]]), y + d[1] * 0.045 + q * q * 0.13 * r, z + d[2] * r * w([d[0], 0, d[2]])]; }); };
  return join(out, tray(0.52, 1.0, 0, 0, 2), tray(0.30, 0.55, 0.35, 0.2, 5), tray(0.74, 0.5, -0.2, 0.1, 8));
}

/** Nageoire triangulaire ou en faucille, à deux faces. */
function fin(out: number[], a: P3, b: P3, c: P3, n: P3): void { for (const v of [a, b, c]) out.push(...v, ...n); }

/** Poisson d'un mètre, tête vers +z. */
export function fishMesh(): Float32Array {
  const out: number[] = [], body = blob(12, 10, d => {
    const z = -d[1], t = (z + 1) / 2, tall = 0.26 * Math.sin(Math.PI * Math.min(1, t * 0.90 + 0.09)) ** 0.8 * (0.55 + 0.55 * t);
    const q = Math.hypot(d[0], d[2]) || 1; return [d[0] / q * tall * 0.40, d[2] / q * tall, -z * -0.42 + 0.06];
  });
  fin(out, [0, 0, -0.34], [0, 0.22, -0.60], [0, 0, -0.46], [1, 0, 0.2]); fin(out, [0, 0, -0.34], [0, -0.22, -0.60], [0, 0, -0.46], [1, 0, 0.2]);
  fin(out, [0, 0.16, 0.22], [0, 0.34, -0.06], [0, 0.10, -0.22], [1, 0.3, 0]); fin(out, [0, -0.16, 0.05], [0, -0.28, -0.14], [0, -0.09, -0.24], [1, -0.3, 0]);
  for (const s of [-1, 1]) fin(out, [s * 0.07, -0.02, 0.20], [s * 0.20, -0.09, 0.04], [s * 0.07, -0.07, 0.10], [s * 0.5, 0.8, 0]);
  return join(body, out);
}

export function turtleMesh(): Float32Array {
  const shell = blob(12, 20, d => [d[0] * 0.44, d[1] > 0 ? d[1] * 0.24 : d[1] * 0.09, d[2] * (0.56 - 0.05 * d[2])]);
  const head = moved(blob(7, 10, d => [d[0] * 0.10, d[1] * 0.095, d[2] * 0.16]), [0, 0.03, 0.68]);
  const paddle = (x: number, z: number, long: number, sweep: number): Float32Array => blob(5, 10, d => { const t = (d[0] + 1) / 2; return [x + Math.sign(x) * t * long, 0.01 + d[1] * 0.025, z - t * t * sweep + d[2] * (0.13 - 0.08 * t)]; });
  return join(shell, head, paddle(0.32, 0.36, 0.72, 0.42), paddle(-0.32, 0.36, 0.72, 0.42), paddle(0.26, -0.40, 0.32, 0.22), paddle(-0.26, -0.40, 0.32, 0.22));
}

export function mantaMesh(): Float32Array {
  const out: number[] = [];
  bar(out, [0, 0, -0.5], [0, 0.02, -1.7], 0.022, 0.004, 5);
  const wing = blob(12, 40, d => { const a = Math.abs(d[0]), thick = 0.13 * (1 - a) ** 1.4 + 0.008; return [Math.sign(d[0]) * a ** 0.85 * 1.35, d[1] * thick, d[2] * 0.62 * (1 - a * 0.55) - a * a * 0.30 + 0.05]; });
  const horn = (s: number): Float32Array => blob(5, 8, d => [s * 0.20 + d[0] * 0.035, d[1] * 0.045, 0.68 + d[2] * 0.15]);
  return join(wing, horn(-1), horn(1), out);
}

/** Méduse : ombrelle, bras et filaments ; la pulsation est dans le shader. */
export function jellyMesh(): Float32Array {
  const out: number[] = [], bell = blob(12, 18, d => { const y = d[1], r = Math.hypot(d[0], d[2]) || 1; return y > -0.2 ? [d[0] * 0.62, y * 0.52, d[2] * 0.62] : [d[0] / r * 0.60 * Math.max(0, (1 + y) / 0.8), -0.104 + (0.2 + y) * -0.28, d[2] / r * 0.60 * Math.max(0, (1 + y) / 0.8)]; });
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * 6.283, inner = k % 3 === 0, r = inner ? 0.14 : 0.52, long = inner ? 1.1 : 1.5 + 0.5 * Math.sin(k * 7);
    let p: P3 = [Math.cos(a) * r, -0.1, Math.sin(a) * r];
    for (let i = 1; i <= 5; i++) { const t = i / 5, q: P3 = [Math.cos(a + t * 0.5) * r * (1 - 0.35 * t) + 0.05 * Math.sin(i * 2 + k), -0.1 - long * t, Math.sin(a + t * 0.5) * r * (1 - 0.35 * t) + 0.05 * Math.cos(i * 2.3 + k)]; const w = (inner ? 0.05 : 0.014) * (1.15 - t); bar(out, p, q, w, w * 0.85, inner ? 5 : 3); p = q; }
  }
  return join(bell, out);
}

export const KELP_HALF_WIDTH = 0.16;

/** Varech géant : quelques stipes ondulants, garnis de longues lames. */
export function kelpGeometry(variant: number): Float32Array {
  const out: number[] = [], rnd = seededRandom(1201 + variant * 77);
  const v = (p: P3, n: P3, u: number, w: number, ao: number): void => { const l = Math.hypot(...n) || 1; out.push(...p, ...n.map(c => c / l), u, w, ao); };
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + rnd(), bx = Math.cos(a) * 0.035, bz = Math.sin(a) * 0.035, high = 0.72 + 0.27 * rnd(), phase = rnd() * 6;
    const stem = (t: number): P3 => [bx * (1 + t) + 0.030 * Math.sin(t * 7 + phase) * t, t * high, bz * (1 + t) + 0.022 * Math.cos(t * 6 + phase) * t];
    for (let i = 0; i < 14; i++) {
      const p = stem(i / 14), q = stem((i + 1) / 14), w = 0.0035;
      for (const [dx, dz] of [[w, 0], [0, w]]) { const n: P3 = [dz ? 1 : 0, 0, dx ? 1 : 0]; const c = (b: P3, s: number): void => v([b[0] + dx * s, b[1], b[2] + dz * s], n, 2, 0, 0.7); c(p, -1); c(p, 1); c(q, 1); c(p, -1); c(q, 1); c(q, -1); }
    }
    for (let i = 2; i < 34; i++) {
      const t = i / 34, p = stem(t), b = i * 2.4 + rnd(), long = (0.075 + 0.05 * rnd()) * (1.1 - 0.35 * t), droop = 0.25 + 0.5 * rnd(), half = 0.013;
      const dir: P3 = [Math.cos(b), droop, Math.sin(b)], side: P3 = [-Math.sin(b) * 0.55, 0.8, Math.cos(b) * 0.55], n: P3 = [Math.cos(b) * 0.4, 0.75, Math.sin(b) * 0.4];
      const at = (u: number, w: number): void => v([p[0] + dir[0] * long * w + side[0] * half * u, p[1] + dir[1] * long * w - w * w * long * 0.3 + side[1] * half * u, p[2] + dir[2] * long * w + side[2] * half * u], n, 0.25 + u * 0.24, w, 0.35 + 0.65 * t);
      at(-1, 0); at(1, 0); at(1, 1); at(-1, 0); at(1, 1); at(-1, 1);
    }
  }
  return new Float32Array(out);
}

/** À gauche une lame de varech, à droite des rubans de posidonie. Rouge : clarté. */
export function kelpTexture(): HTMLCanvasElement {
  const cv = document.createElement('canvas'), N = 512, rnd = seededRandom(91);
  cv.width = N * 2; cv.height = N;
  const g = cv.getContext('2d')!;
  g.fillStyle = 'rgb(150,0,0)'; g.beginPath(); g.moveTo(N / 2, N);
  for (let i = 0; i <= 40; i++) { const t = i / 40; g.lineTo(N / 2 + N * 0.44 * Math.sin(Math.PI * t ** 0.7) ** 0.7 * (1 + 0.10 * Math.sin(t * 40)), N * (1 - t)); }
  for (let i = 40; i >= 0; i--) { const t = i / 40; g.lineTo(N / 2 - N * 0.44 * Math.sin(Math.PI * t ** 0.7) ** 0.7 * (1 + 0.10 * Math.cos(t * 37)), N * (1 - t)); }
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? 70 : 230},0,0,0.5)`; g.lineWidth = 3 + 5 * rnd(); const x = N * rnd(); g.beginPath(); g.moveTo(N / 2, N); g.quadraticCurveTo(x, N / 2, N / 2 + (x - N / 2) * 0.5, 0); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  g.save(); g.beginPath(); g.rect(N + 4, 0, N - 8, N); g.clip();
  for (let i = 0; i < 46; i++) {
    const x = N + N * (0.10 + 0.80 * rnd()), top = N * (0.04 + 0.5 * rnd()), bend = (rnd() - 0.5) * N * 0.30, w = 7 + 9 * rnd();
    g.fillStyle = `rgb(${Math.round(60 + 190 * rnd())},0,0)`; g.beginPath(); g.moveTo(x - w, N);
    g.quadraticCurveTo(x - w * 0.8, (N + top) / 2, x + bend, top); g.quadraticCurveTo(x + w * 1.1, (N + top) / 2, x + w, N); g.fill();
  }
  g.restore();
  return cv;
}

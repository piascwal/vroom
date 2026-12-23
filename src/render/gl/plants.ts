// Géométrie des plantes et des objets posés au bord de la route.
//
// De près on dessine cette géométrie ; de loin, une image d'elle (« imposteur ») rendue une
// fois au chargement, avec ses normales, donc éclairée par le même soleil.
import { hash2 } from './noise';
import { seededRandom } from '../../audio/engine-wave';

/** Sommet : position (3), normale (3), texture (2), ombrage propre (1). Hauteur totale : 1. */
export const PLANT_FLOATS = 9;
/** Demi-largeur du sapin couverte par l'imposteur, en fraction de la hauteur. */
export const FIR_HALF_WIDTH = 0.30;

export function firGeometry(variant: number): Float32Array {
  const rnd = seededRandom(991 + variant * 131);
  const out: number[] = [];
  const push = (p: number[], n: number[], u: number, v: number, ao: number): void => {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    out.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, u, v, ao);
  };
  // tronc : u > 1 signale l'écorce au shader
  for (let i = 0; i < 6; i++) {
    const a0 = i / 6 * Math.PI * 2, a1 = (i + 1) / 6 * Math.PI * 2, r = 0.014;
    const p0 = [Math.cos(a0) * r, 0, Math.sin(a0) * r], p1 = [Math.cos(a1) * r, 0, Math.sin(a1) * r], top = [0, 0.95, 0];
    push(p0, p0, 2, 0, 0.6); push(p1, p1, 2, 0, 0.6); push(top, p0, 2, 1, 0.5);
  }
  const spread = 0.200 + 0.045 * rnd(), whorls = 25 + Math.floor(rnd() * 4);
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1), t = f * (1.45 - 0.45 * f);   // 0 en bas, 1 à la cime, où les étages se resserrent
    const y = 0.06 + 0.90 * t + (rnd() - 0.5) * 0.016;
    const count = t > 0.9 ? 5 : t > 0.6 ? 6 : 7;
    const turn = rnd() * 6.283;
    for (let b = 0; b < count; b++) {
      const az = turn + (b + (rnd() - 0.5) * 0.7) / count * 6.283;
      const len = (spread * Math.pow(1 - t, 0.95) + 0.016) * (0.58 + 0.60 * rnd());
      const rise = -0.42 + 1.7 * t * t * t + (rnd() - 0.5) * 0.2;   // tombantes en bas, dressées en haut
      const cx = Math.cos(az), cz = Math.sin(az), half = len * 0.36 + 0.007;
      for (const roll of [0.5, -0.5]) {
        // travers de la nappe : incliné, pour qu'une branche ne soit jamais vue par la tranche
        const sx = -cz * Math.cos(roll), sy = Math.sin(roll), sz = cx * Math.cos(roll);
        const ring = (k: number): number[] => {
          const q = k / 2, sag = -0.35 * len * q * q * (1 - t);
          return [cx * len * q, y + rise * len * q + sag, cz * len * q];
        };
        for (let k = 0; k < 2; k++) {
          const a = ring(k), c = ring(k + 1);
          const corner = (p: number[], side: number, v: number): void => {
            const q = [p[0] + sx * half * side, p[1] + sy * half * side, p[2] + sz * half * side];
            const n = [q[0] * 4.5, 0.45 + sy * side * 0.5, q[2] * 4.5];
            const depth = Math.hypot(q[0], q[2]) / (spread * (1 - t) + 0.03);
            push(q, n, side * 0.5 + 0.5, v, Math.min(1, 0.05 + 0.95 * depth * depth) * (0.72 + 0.28 * t));
          };
          corner(a, -1, k / 2); corner(a, 1, k / 2); corner(c, 1, (k + 1) / 2);
          corner(a, -1, k / 2); corner(c, 1, (k + 1) / 2); corner(c, -1, (k + 1) / 2);
        }
      }
    }
  }
  return new Float32Array(out);
}

/** Une branche vue à plat, enneigée ou non. Rouge : clarté ; vert : neige ; opacité : découpe. */
export function branchTexture(snowy = true): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 1024;
  const g = cv.getContext('2d')!, rnd = seededRandom(4242);
  const W = cv.width, H = cv.height;
  g.lineCap = 'round';
  const ink = (light: number, snow: number): string => `rgb(${Math.round(light * 255)},${Math.round(snow * 255)},0)`;
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, color: string): void => {
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  };
  type Twig = { x: number; y: number; ang: number; len: number; needle: number };
  const twigs: Twig[] = [];
  const needles = (t: Twig, every: number, chance: number): void => {
    for (let d = 0; d < t.len; d += every) {
      const f = d / t.len, px = t.x + Math.sin(t.ang) * d, py = t.y - Math.cos(t.ang) * d;
      for (const sd of [-1, 1]) {
        if (rnd() > chance) continue;
        const l = t.needle * (1 - 0.5 * f) * (0.55 + 0.75 * rnd()), a = t.ang + sd * (0.55 + rnd() * 0.65);
        line(px, py, px + Math.sin(a) * l, py - Math.cos(a) * l, 1.6 + rnd() * 1.4, ink(0.10 + 0.75 * rnd() * rnd(), 0));
      }
    }
  };
  // le pied de la branche est en bas de l'image (v = 0) ; les rameaux se dédoublent
  twigs.push({ x: W / 2, y: H, ang: 0, len: H * 0.93, needle: 40 });
  for (let i = 0; i < 26; i++) {
    const f = 0.04 + 0.90 * (i + rnd() * 0.7) / 26, sd = i % 2 ? 1 : -1, y = H * (1 - f * 0.93);
    const len = W * 0.55 * Math.sin(Math.PI * Math.min(1, 0.20 + f * 0.80)) * (0.62 + 0.5 * rnd()), ang = sd * (0.72 + rnd() * 0.42);
    const twig = { x: W / 2, y, ang, len, needle: 34 };
    twigs.push(twig);
    for (let k = 0; k < 2; k++) {
      const q = 0.25 + 0.45 * rnd();
      twigs.push({ x: twig.x + Math.sin(ang) * len * q, y: y - Math.cos(ang) * len * q, ang: ang + (k ? 1 : -1) * (0.45 + 0.35 * rnd()), len: len * (0.28 + 0.25 * rnd()), needle: 28 });
    }
  }
  for (const t of twigs) {
    line(t.x, t.y, t.x + Math.sin(t.ang) * t.len, t.y - Math.cos(t.ang) * t.len, 5, ink(0.10, 0));
    needles(t, snowy ? 2.6 : 1.8, 0.92);
  }
  // la neige s'accroche au dos des rameaux, par petits amas inégaux
  if (snowy) for (const t of twigs) for (let d = t.len * 0.08; d < t.len; d += 3) {
    const load = Math.sin(d * 0.045 + t.x + t.y * 0.7) * 0.5 + 0.5;       // coulées et trous
    if (rnd() > load * 0.78) continue;
    const r = (3 + 11 * rnd() * load) * (1 - 0.35 * d / t.len), off = (rnd() - 0.5) * 15;
    g.fillStyle = ink(0.45 + 0.55 * rnd(), 1);
    g.beginPath();
    g.ellipse(t.x + Math.sin(t.ang) * d + Math.cos(t.ang) * off, t.y - Math.cos(t.ang) * d + Math.sin(t.ang) * off, r * 1.25, r * 0.8, t.ang + 1.57, 0, 6.3);
    g.fill();
  }
  // quelques aiguilles repassent devant : le bord des amas n'est jamais net
  for (const t of twigs) needles(t, 7, 0.55);
  return cv;
}

/** Rocher : icosphère subdivisée puis cabossée. Position (3), normale (3), en facettes. */
export function rockGeometry(): Float32Array {
  const p = (1 + Math.sqrt(5)) / 2;
  type V = [number, number, number];
  const base: V[] = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
  let faces: V[][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => base[i]));
  const mid = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  for (let k = 0; k < 2; k++) faces = faces.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
  const bump = (v: V): V => {
    const l = Math.hypot(...v), n = v.map(q => q / l) as V;
    const q = n.map(c => Math.round(c * 2.4)), r = 0.78 + 0.36 * hash2(q[0] * 7 + q[1], q[2] * 5 + q[1], 9) + 0.10 * hash2(Math.round(n[0] * 40), Math.round(n[1] * 40 + n[2] * 57), 10);
    return [n[0] * r * 1.25, n[1] * r * 0.8, n[2] * r];
  };
  const out: number[] = [];
  for (const f of faces) {
    const [a, b, c] = f.map(bump);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    if (n[0] * a[0] + n[1] * a[1] + n[2] * a[2] < 0) n = n.map(q => -q);
    for (const v of [a, b, c]) out.push(...v, ...n);
  }
  return new Float32Array(out);
}

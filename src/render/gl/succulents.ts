// Cactus de la scène Désert, au format de plants.ts. Coordonnée de texture u = 3 : peau de
// cactus, v allant du creux (0) à l'arête (1) d'une côte.
import { seededRandom } from '../../audio/engine-wave';

type V = [number, number, number];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Colonne côtelée le long d'une ligne contenue dans un plan de normale `side`, au bout arrondi. */
function column(out: number[], path: V[], radius: number, side: V, ribs: number): void {
  const PER = 4, N = ribs * PER, last = path.length - 1;
  const rings = path.map((p, i) => {
    const along = unit([0, 1, 2].map(k => path[Math.min(last, i + 1)][k] - path[Math.max(0, i - 1)][k]) as V), other = cross(along, side);
    // le bout se referme en dôme sur les trois derniers anneaux
    const end = Math.max(0, i - (last - 3)) / 3, r = radius * Math.sqrt(Math.max(0, 1 - end * end)) * (0.90 + 0.10 * Math.sin(i * 1.3));
    return Array.from({ length: N + 1 }, (_, j) => {
      const a = j / N * Math.PI * 2, phase = j % PER, rib = phase === 0 ? 1 : phase === 2 ? 0 : 0.55;
      const n = [0, 1, 2].map(k => side[k] * Math.cos(a) + other[k] * Math.sin(a)) as V, t = [0, 1, 2].map(k => other[k] * Math.cos(a) - side[k] * Math.sin(a)) as V;
      const lean = phase === 1 ? 0.75 : phase === 3 ? -0.75 : 0, q = r * (0.80 + 0.20 * rib);
      const normal = unit([0, 1, 2].map(k => n[k] + t[k] * lean + along[k] * end * 1.6) as V);
      return [p[0] + n[0] * q, p[1] + n[1] * q, p[2] + n[2] * q, ...normal, 3, rib, 0.45 + 0.55 * rib];
    });
  });
  for (let i = 0; i < last; i++) for (let j = 0; j < N; j++) {
    const a = rings[i][j], b = rings[i][j + 1], c = rings[i + 1][j + 1], d = rings[i + 1][j];
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
}

export const SAGUARO_HALF_WIDTH = 0.24;

/** Saguaro : un fût et zéro à trois bras en chandelier, selon la variante. */
export function saguaroGeometry(variant: number): Float32Array {
  const rnd = seededRandom(1201 + variant * 47), out: number[] = [], bow = (rnd() - 0.5) * 0.03;
  const trunk = Array.from({ length: 15 }, (_, i): V => { const t = i / 14; return [bow * Math.sin(t * 3), i < 12 ? -0.01 + t * 1.10 : 0.933 + (i - 11) * 0.0217, 0]; });
  column(out, trunk, 0.038, [0, 0, 1], 11);
  const arms = [2, 3, 1][variant % 3];
  for (let k = 0; k < arms; k++) {
    const az = k * 2.6 + variant * 1.1 + rnd() * 0.6, y0 = 0.36 + 0.13 * k + 0.08 * rnd(), reach = 0.105 + 0.035 * rnd(), top = Math.min(0.93, y0 + 0.24 + 0.22 * rnd());
    const dx = Math.cos(az), dz = Math.sin(az), at = (d: number, y: number): V => [dx * d, y, dz * d];
    const path = [at(0.01, y0 - 0.02), at(0.045, y0 - 0.012), at(reach * 0.70, y0), at(reach * 0.93, y0 + 0.022), at(reach, y0 + 0.062)];
    for (let i = 1; i <= 8; i++) path.push(at(reach + 0.004 * i, y0 + 0.062 + (top - y0 - 0.062) * (i < 6 ? i / 6.4 : 0.80 + (i - 5) * 0.066)));
    column(out, path, 0.025 + 0.004 * rnd(), [-dz, 0, dx], 9);
  }
  return new Float32Array(out);
}

export const PEAR_HALF_WIDTH = 0.85;

/** Figuier de Barbarie : des raquettes plates, empilées les unes sur les autres. */
export function pricklyPearGeometry(): Float32Array {
  const rnd = seededRandom(1607), out: number[] = [];
  const pad = (foot: V, up: V, size: number, turn: number): void => {
    const right = unit(cross(up, [Math.sin(turn), 0, Math.cos(turn)])), face = unit(cross(right, up)), c = [0, 1, 2].map(k => foot[k] + up[k] * size) as V, LA = 7, LO = 12;
    const v = (i: number, j: number): number[] => {
      const a = i / LA * Math.PI, b = j / LO * Math.PI * 2, x = Math.sin(a) * Math.cos(b), z = Math.sin(a) * Math.sin(b), y = -Math.cos(a);
      const p = [0, 1, 2].map(k => c[k] + right[k] * x * size * 0.80 + up[k] * y * size + face[k] * z * size * 0.17);
      const n = unit([0, 1, 2].map(k => right[k] * x * 0.45 + up[k] * y * 0.4 + face[k] * z * 2.4) as V);
      return [...p, ...n, 3, 0.45 + 0.4 * Math.sin(a * 5) * Math.sin(b * 5), 0.45 + 0.55 * Math.min(1, Math.max(0, p[1]))];
    };
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) out.push(...v(i, j), ...v(i + 1, j), ...v(i + 1, j + 1), ...v(i, j), ...v(i + 1, j + 1), ...v(i, j + 1));
  };
  const grow = (foot: V, up: V, size: number, level: number): void => {
    pad(foot, up, size, rnd() * 6.28);
    if (level > 2) return;
    for (let k = 0; k < (level ? 1 + Math.round(rnd()) : 2); k++) {
      const next = unit([up[0] + (rnd() - 0.5) * 1.3, Math.max(0.45, up[1]), up[2] + (rnd() - 0.5) * 1.3]);
      grow([0, 1, 2].map(i => foot[i] + up[i] * size * 1.85 + next[i] * 0.01) as V, next, size * (0.78 + 0.12 * rnd()), level + 1);
    }
  };
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * 6.28 + rnd(), d = 0.12 + 0.28 * rnd();
    grow([Math.cos(a) * d, -0.03, Math.sin(a) * d], unit([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), 0.14 + 0.03 * rnd(), 1);
  }
  return new Float32Array(out);
}

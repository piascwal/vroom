// Espace : une piste de verre lumineuse entre les planètes et les astéroïdes. Rien sous la route.
import type { SceneSpec } from '../road-scene';
import { fbm2 } from '../noise';
import { bar, box, type P3 } from '../solids';
import { SPACE_LOOK } from './space-look';
import { POST_H, ROCKS, SLAB, glowsOf, postsOf, rocksOf, slabsOf } from './space-terrain';
import planetsUrl from '../../../assets/planetes.webp';

const mesh = (build: (out: number[]) => void): Float32Array => { const out: number[] = []; build(out); return new Float32Array(out); };

export function createScene(): SceneSpec {
  return {
    look: SPACE_LOOK,
    sun: { az: -31 * Math.PI / 180, el: 13 * Math.PI / 180 },
    panorama: { url: planetsUrl, height: 0 },         // un atlas de planètes, lu par space-look.ts
    plants: [], plantsOf: () => [],
    // l'ordre fixe `uKind` dans space-look.ts : rive de la piste, balise, puis les astéroïdes
    solids: [
      { mesh: mesh(o => { box(o, [0, 0.05], [-0.30, 0.03], [-SLAB / 2, SLAB / 2]); box(o, [-0.5, 0], [-0.42, -0.30], [-SLAB / 2 + 0.2, SLAB / 2 - 0.2]); }), range: 640, behind: 8, spotsOf: slabsOf },
      { mesh: mesh(post), range: 520, behind: 2, spotsOf: postsOf },
      ...Array.from({ length: ROCKS }, (_, k) => ({ mesh: asteroid(k), range: 640, behind: 12, spin: 0.7, spotsOf: (chunk: number) => rocksOf(chunk).filter(r => r.kind === k) })),
    ],
    glows: { range: 520, spotsOf: glowsOf },
    shadow: { half: 30, depth: 60 },
    particles: { count: 90, tint: [0.62, 0.74, 0.95], fall: 0 },
  };
}

function post(out: number[]): void {
  box(out, [-0.30, 0.09], [-0.22, -0.10], [-0.12, 0.12]);
  bar(out, [0, -0.12, 0], [0, POST_H - 0.09, 0], 0.050, 0.030, 8);
  bar(out, [0, POST_H - 0.09, 0], [0, POST_H + 0.07, 0], 0.062, 0.062, 8);
  bar(out, [0, POST_H + 0.07, 0], [0, POST_H + 0.10, 0], 0.062, 0.01, 8);
}

/** Caillou : une sphère déformée, creusée de quelques larges cratères ; le grain fin est dans le shader. */
function asteroid(seed: number): Float32Array {
  const N = 26, M = 40, r = (k: number): number => { const v = Math.sin((seed + 1) * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };
  const pits = Array.from({ length: 11 }, (_, i) => { const u = r(i) * 2 - 1, a = r(i + 20) * Math.PI * 2, s = Math.sqrt(1 - u * u); return { p: [s * Math.cos(a), u, s * Math.sin(a)], size: 0.16 + r(i + 40) ** 2 * 0.42 }; });
  const stretch = [1, 0.66 + 0.2 * r(70), 0.78 + 0.2 * r(71)];
  const at = (i: number, j: number): P3 => {
    const t = i / N * Math.PI, f = (j % M) / M * Math.PI * 2, d = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)];
    const lump = (a: number, b: number, k: number): number => fbm2(a + 7 * seed + k, b + 3 * k, 4, 40 + k) - 0.5;
    let h = 1 + 0.5 * (lump(d[0] * 1.4, d[1] * 1.4, 1) + lump(d[1] * 1.4, d[2] * 1.4, 2) + lump(d[2] * 1.4, d[0] * 1.4, 3));
    for (const { p, size } of pits) {
      const q = Math.acos(Math.min(1, d[0] * p[0] + d[1] * p[1] + d[2] * p[2])) / size;
      if (q < 1) h -= size * 0.34 * (1 - q * q); else if (q < 1.4) h += size * 0.07 * (1.4 - q) / 0.4;
    }
    return d.map((v, k) => v * h * stretch[k]) as P3;
  };
  const normal = (i: number, j: number): number[] => {
    if (i === 0 || i === N) return [0, i ? -1 : 1, 0];
    const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j + M - 1), d = at(i, j + 1);
    const u = b.map((v, k) => v - a[k]), v = d.map((w, k) => w - c[k]);
    const n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n);
    return n.map(w => w / l);
  };
  const grid = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: M }, (_, j) => [...at(i, j), ...normal(i, j)]));
  const out: number[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const k = (j + 1) % M;
    out.push(...grid[i][j], ...grid[i + 1][j], ...grid[i + 1][k], ...grid[i][j], ...grid[i + 1][k], ...grid[i][k]);
  }
  return new Float32Array(out);
}

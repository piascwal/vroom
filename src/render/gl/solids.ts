// Briques pour les objets pleins : position (3) puis normale (3) par sommet.
export type Range = [number, number];
export type P3 = [number, number, number];

/** Quadrilatère a-b-c-d, de normale `n`. */
export function quad(out: number[], a: P3, b: P3, c: P3, d: P3, n: P3): void {
  for (const v of [a, b, c, a, c, d]) out.push(...v, ...n);
}

export function box(out: number[], [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range): void {
  quad(out, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
  quad(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  quad(out, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  quad(out, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0]);
  quad(out, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
  quad(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
}

/** Barre de `a` à `b`, à `sides` pans, de rayon `ra` puis `rb`. */
export function bar(out: number[], a: P3, b: P3, ra: number, rb = ra, sides = 6): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ref = Math.abs(d[1]) > Math.hypot(d[0], d[2]) ? [1, 0, 0] : [0, 1, 0];
  const cross = (p: number[], q: number[]): number[] => { const c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...c); return c.map(v => v / l); };
  const x = cross(d, ref), y = cross(d, x);
  const v = (p: P3, r: number, i: number): number[] => {
    const t = i / sides * Math.PI * 2, n = [0, 1, 2].map(k => x[k] * Math.cos(t) + y[k] * Math.sin(t));
    return [...p.map((c, k) => c + n[k] * r), ...n];
  };
  for (let i = 0; i < sides; i++) out.push(...v(a, ra, i), ...v(a, ra, i + 1), ...v(b, rb, i + 1), ...v(a, ra, i), ...v(b, rb, i + 1), ...v(b, rb, i));
}

/** Fil de `a` à `b` pour un objet `thin` : deux rubans en croix, dont la normale est le travers. */
export function wire(out: number[], a: P3, b: P3): void {
  const flat = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
  for (const n of [flat ? [0, 0, 1] : [1, 0, 0], [0, 1, 0]]) {
    const v = (p: P3, side: number): void => { out.push(...p, ...n.map(c => c * side)); };
    v(a, -1); v(a, 1); v(b, 1); v(a, -1); v(b, 1); v(b, -1);
  }
}

/** Surface fermée et lisse : `at` déforme la sphère unité, découpée en `n` parallèles et `m` méridiens. */
export function blob(n: number, m: number, at: (direction: P3) => P3): Float32Array {
  const point = (i: number, j: number): P3 => {
    const t = i / n * Math.PI, f = (j % m) / m * Math.PI * 2;
    return at([Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]);
  };
  const normal = (i: number, j: number): number[] => {
    if (i === 0 || i === n) return [0, i ? -1 : 1, 0];
    const a = point(i - 1, j), b = point(i + 1, j), c = point(i, j + m - 1), d = point(i, j + 1);
    const u = b.map((v, k) => v - a[k]), v = d.map((w, k) => w - c[k]);
    const w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...w) || 1;
    return w.map(k => k / l);
  };
  const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m }, (_, j) => [...point(i, j), ...normal(i, j)]));
  const out: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const k = (j + 1) % m;
    out.push(...grid[i][j], ...grid[i + 1][j], ...grid[i + 1][k], ...grid[i][j], ...grid[i + 1][k], ...grid[i][k]);
  }
  return new Float32Array(out);
}

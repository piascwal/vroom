// Monde en blocs : faces de cubes, avec un numéro de matière. Sommets au format des objets pleins
// (position, normale) ; la matière `m` est portée par la longueur de la normale, qui vaut 1 + m.
import { quad, type P3, type Range } from './solids';

const face = (out: number[], a: P3, b: P3, c: P3, d: P3, n: P3, m: number): void => quad(out, a, b, c, d, n.map(v => v * (1 + m)) as P3);

/** Pavé de matière `m`. */
export function block(out: number[], [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, m: number, sides = 63): void {
  if (sides & 1) face(out, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], m);
  if (sides & 2) face(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], m);
  if (sides & 4) face(out, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], m);
  if (sides & 8) face(out, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], m);
  if (sides & 16) face(out, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], m);
  if (sides & 32) face(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], m);
}

/** Assemblage de cubes d'un mètre, centrés en x et z ; les faces entre deux cubes sont omises. */
export function blocks(list: [x: number, y: number, z: number, m: number][]): Float32Array {
  const key = (x: number, y: number, z: number): string => `${x},${y},${z}`, full = new Set(list.map(([x, y, z]) => key(x, y, z))), out: number[] = [];
  for (const [x, y, z, m] of list) {
    const open = [[0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0]].reduce((s, [a, b, c], i) => full.has(key(x + a, y + b, z + c)) ? s : s | 1 << i, 0);
    block(out, [x - 0.5, x + 0.5], [y, y + 1], [z - 0.5, z + 0.5], m, open);
  }
  return new Float32Array(out);
}

/** Bandes de même valeur dans une suite : [début, fin exclue, valeur], coupées tous les `max` éléments. */
function* runs(n: number, max: number, value: (i: number) => string | null): Generator<[number, number, string]> {
  for (let i = 0; i < n;) {
    const v = value(i); let j = i + 1;
    while (j < n && j % max && value(j) === v) j++;
    if (v !== null) yield [i, j, v];
    i = j;
  }
}

/**
 * Relief en colonnes de blocs sur `length` mètres de route : `edges` donne les bords des colonnes
 * (de `from` vers l'extérieur, des deux côtés), dont la largeur est aussi le pas le long de la
 * route. Aucune face ne dépasse 4 m de long, sinon elle ne suivrait pas la route dans les virages. Les faces tournées vers l'avant ne se voient jamais de la voiture : elles sont omises.
 */
export function columns(edges: number[], length: number, start: number, height: (lat: number, s: number) => number): Float32Array {
  const out: number[] = [];
  const tops = new Map<string, { x: Range; z: Range; y: number; column: number }>();
  const at = (side: number, c: number, s: number): number => {
    if (c < 0) return 0;
    const w = edges[c + 1] - edges[c], k = Math.floor(s / w);
    return height(side * (edges[c] + w / 2), start + (k + 0.5) * w);
  };
  for (const side of [-1, 1]) for (let c = 0; c < edges.length - 1; c++) {
    const w = edges[c + 1] - edges[c], n = length / w, own = Array.from({ length: n }, (_, i) => at(side, c, i * w));
    const x: Range = side > 0 ? [edges[c], edges[c + 1]] : [-edges[c + 1], -edges[c]];
    const max = Math.max(1, 4 / w);
    for (const [i, j, v] of runs(n, max, k => String(own[k]))) {
      // une dalle prolonge celle de la colonne voisine si elles sont de niveau
      const z: Range = [i * w, j * w], key = `${side},${z},${v}`, last = tops.get(key);
      if (last?.column === c - 1) { last.x = [Math.min(last.x[0], x[0]), Math.max(last.x[1], x[1])]; last.column = c; continue; }
      if (last) block(out, last.x, [0, last.y], last.z, 0, 16);
      tops.set(key, { x, z, y: +v, column: c });
    }
    // flancs : jusqu'au plus bas des voisins, qui peuvent être plus fins
    for (const [d, bit] of [[-1, side > 0 ? 4 : 8], [1, side > 0 ? 8 : 4]]) {
      if (c + d >= edges.length - 1) continue;
      const next = c + d < 0 ? 1 : edges[c + d + 1] - edges[c + d];
      const low = own.map((_, i) => { let l = Infinity; for (let s = i * w + 0.01; s < (i + 1) * w; s += next) l = Math.min(l, at(side, c + d, s)); return l; });
      for (const [i, j, v] of runs(n, max, k => low[k] < own[k] ? `${low[k]}|${own[k]}` : null)) { const [a, b] = v.split('|').map(Number); block(out, x, [a, b], [i * w, j * w], 0, bit); }
    }
    for (let i = 0; i < n; i++) { const before = at(side, c, i * w - w / 2); if (before < own[i]) block(out, x, [before, own[i]], [i * w, (i + 1) * w], 0, 1); }
  }
  for (const { x, y, z } of tops.values()) block(out, x, [0, y], z, 0, 16);
  return new Float32Array(out);
}

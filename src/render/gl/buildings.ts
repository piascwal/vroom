// Immeubles de la scène Ville : volumes, corniches, balcons, escaliers de secours et toits équipés.
// Comme dans voxels.ts, la longueur de la normale porte la matière (voir MATTER). Les fenêtres sont
// peintes par city-look.ts selon une trame ; volumes et balcons y sont alignés (`BAY`, `FLOOR`).
import { bar, blob, box, type P3, type Range } from './solids';

export const MATTER = { facade: 1, trim: 2, metal: 3, wood: 4, sign: 5, rail: 6 } as const;
type Matter = typeof MATTER[keyof typeof MATTER];

interface Plan { style: 'balcony' | 'office' | 'stone' | 'brick' | 'curtain'; half: [number, number]; floors: number }
/** Largeur d'une travée et hauteur d'un étage, par style ; les mêmes que `cell` dans city-look.ts. */
export const BAY = { balcony: 2.6, office: 1.5, stone: 2.6, brick: 2.6, curtain: 1.6 }, FLOOR = { balcony: 3.1, office: 3.6, stone: 3.1, brick: 3.1, curtain: 3.5 };
/** Demi-largeurs en travées. Le rang fixe `uKind` : trois objets du décor passent avant. */
export const PLANS: Plan[] = [
  { style: 'balcony', half: [4, 4], floors: 11 }, { style: 'office', half: [9, 7], floors: 13 }, { style: 'stone', half: [4, 5], floors: 19 },
  { style: 'brick', half: [6, 4], floors: 13 }, { style: 'curtain', half: [8, 8], floors: 21 }, { style: 'curtain', half: [8, 8], floors: 25 },
];
export const heightOf = ({ style, floors }: Plan): number => floors * FLOOR[style];

export function buildingMesh(kind: number): Float32Array {
  const plan = PLANS[kind], { style } = plan, bay = BAY[style], floor = FLOOR[style], out: number[] = [];
  const w = plan.half[0] * bay, d = plan.half[1] * bay, top = heightOf(plan);
  const add = (matter: Matter, build: (o: number[]) => void): void => { const o: number[] = []; build(o); for (let i = 0; i < o.length; i++) out.push(i % 6 > 2 ? o[i] * matter : o[i]); };
  const slab = (matter: Matter, x: Range, y: Range, z: Range): void => add(matter, o => box(o, x, y, z));
  const ring = (sx: number, sz: number, y0: number, y1: number, over: number): void => slab(MATTER.trim, [-sx - over, sx + over], [y0, y1], [-sz - over, sz + over]);
  /** Volume et son couronnement : une corniche en deux ressauts, puis l'acrotère, creux au-dessus du toit. */
  const block = (sx: number, sz: number, y0: number, y1: number): void => {
    slab(MATTER.facade, [-sx, sx], [y0, y1], [-sz, sz]);
    ring(sx, sz, y1 - 0.35, y1 - 0.05, 0.22); ring(sx, sz, y1 - 0.05, y1 + 0.12, 0.42);
    for (const s of [-1, 1]) { slab(MATTER.trim, [-sx - 0.1, sx + 0.1], [y1, y1 + 0.95], s < 0 ? [-sz - 0.1, -sz + 0.18] : [sz - 0.18, sz + 0.1]); slab(MATTER.trim, s < 0 ? [-sx - 0.1, -sx + 0.18] : [sx - 0.18, sx + 0.1], [y1, y1 + 0.95], [-sz, sz]); }
  };
  /** Pose un élément sur une façade : `along` le long du mur, `off` vers l'extérieur. */
  const faces = (sx: number, sz: number, each: (put: (matter: Matter, along: Range, y: Range, off: Range) => void, half: number, side: number) => void): void => {
    for (let side = 0; side < 4; side++) {
      const s = side % 2 ? 1 : -1, out2 = ([a, b]: Range, at: number): Range => (s > 0 ? [at + a, at + b] : [-at - b, -at - a]);
      if (side < 2) each((m, along, y, off) => slab(m, along, y, out2(off, sz)), sx, side);
      else each((m, along, y, off) => slab(m, out2(off, sx), y, along), sz, side);
    }
  };
  const roof = (y: number, sx: number, sz: number): void => {
    // édicule d'escalier, groupes froids, gaines
    slab(MATTER.trim, [-sx * 0.35, sx * 0.05], [y, y + 2.9], [-sz * 0.2, sz * 0.25]); slab(MATTER.trim, [-sx * 0.35 - 0.15, sx * 0.05 + 0.15], [y + 2.9, y + 3.1], [-sz * 0.2 - 0.15, sz * 0.25 + 0.15]);
    for (const [x, z, a, h] of [[0.42, -0.55, 1.1, 1.5], [0.42, -0.2, 1.1, 1.5], [-0.6, 0.55, 0.9, 1.1], [0.1, 0.6, 0.7, 1.9]] as const) slab(MATTER.metal, [sx * x - a, sx * x + a], [y + 0.25, y + 0.25 + h], [sz * z - a * 0.8, sz * z + a * 0.8]);
    add(MATTER.metal, o => { bar(o, [-sx * 0.75, y, -sz * 0.7], [-sx * 0.75, y + 2.4, -sz * 0.7], 0.16, 0.16, 6); bar(o, [sx * 0.7, y, sz * 0.65], [sx * 0.7, y + 5.2, sz * 0.65], 0.05, 0.03, 4); for (const h of [3.4, 4.1, 4.8]) bar(o, [sx * 0.7 - 0.8, y + h, sz * 0.65], [sx * 0.7 + 0.8, y + h, sz * 0.65], 0.025, 0.025, 3); });
  };
  const tank = (x: number, y: number, z: number): void => {
    add(MATTER.metal, o => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bar(o, [x + a * 1.15, y, z + b * 1.15], [x + a * 1.0, y + 2.6, z + b * 1.0], 0.09, 0.09, 4); });
    slab(MATTER.metal, [x - 1.5, x + 1.5], [y + 2.5, y + 2.7], [z - 1.5, z + 1.5]);
    add(MATTER.wood, o => { bar(o, [x, y + 2.7, z], [x, y + 5.9, z], 1.55, 1.45, 14); bar(o, [x, y + 5.9, z], [x, y + 7.1, z], 1.65, 0.05, 14); });
  };

  if (style === 'balcony') {
    block(w, d, -2, top); roof(top, w, d); tank(w * 0.45, top, d * 0.35);
    faces(w, d, (put, half, side) => {
      for (let f = 1; f < plan.floors; f++) put(MATTER.trim, [-half, half], [f * floor - 0.12, f * floor + 0.06], [0, 0.07]);
      for (let f = 3; f < plan.floors; f++) for (const k of side % 2 ? [-3, 0, 2] : [-4, -1, 1, 3]) {
        const a = k * bay + 0.12, b = a + bay - 0.24, y = f * floor;
        put(MATTER.trim, [a, b], [y - 0.02, y + 0.16], [0, 1.25]);
        put(MATTER.rail, [a, b], [y + 0.16, y + 1.12], [1.18, 1.22]); put(MATTER.rail, [a, a + 0.04], [y + 0.16, y + 1.12], [0, 1.2]); put(MATTER.rail, [b - 0.04, b], [y + 0.16, y + 1.12], [0, 1.2]);
        put(MATTER.metal, [a, b], [y + 1.10, y + 1.17], [1.16, 1.25]);
      }
    });
  } else if (style === 'office') {
    block(w, d, -2, top); roof(top, w, d);
    // brise-soleil filant à chaque étage, poteaux d'angle, enseigne lumineuse sur le toit
    for (let f = 1; f < plan.floors; f++) ring(w, d, f * floor - 0.14, f * floor + 0.02, 0.55);
    for (const a of [-1, 1]) for (const b of [-1, 1]) slab(MATTER.trim, a < 0 ? [-w - 0.3, -w + 0.7] : [w - 0.7, w + 0.3], [-2, top], b < 0 ? [-d - 0.3, -d + 0.7] : [d - 0.7, d + 0.3]);
    add(MATTER.metal, o => { for (let k = -3; k <= 3; k++) { bar(o, [k * 2, top, -d * 0.8], [k * 2, top + 6.4, -d * 0.8], 0.08, 0.08, 4); bar(o, [k * 2, top + 5, -d * 0.8], [k * 2, top, -d * 0.8 + 2.6], 0.05, 0.05, 4); } });
    slab(MATTER.sign, [-7, 7], [top + 1.9, top + 6.6], [-d * 0.8 - 0.22, -d * 0.8 - 0.10]);
  } else if (style === 'stone') {
    // trois ressauts, pilastres qui filent d'un ressaut à l'autre
    const steps: [number, number, number, number][] = [[w, d, 0, 10], [w - bay, d - bay, 10, 15], [w - 2 * bay, d - 2 * bay, 15, 19]];
    for (const [sx, sz, f0, f1] of steps) {
      block(sx, sz, f0 ? f0 * floor : -2, f1 * floor);
      faces(sx, sz, (put, half) => {
        for (let k = -half / bay; k <= half / bay + 0.01; k++) { const x = Math.max(-half + 0.28, Math.min(half - 0.28, k * bay)); put(MATTER.trim, [x - 0.28, x + 0.28], [f0 ? f0 * floor : -2, f1 * floor], [0, 0.22]); }
        put(MATTER.trim, [-half, half], [(f0 + 1) * floor - 0.16, (f0 + 1) * floor + 0.10], [0, 0.34]);
      });
    }
    slab(MATTER.trim, [-2.6, 2.6], [top, top + 4.2], [-2.6, 2.6]); add(MATTER.metal, o => { bar(o, [0, top + 4.2, 0], [0, top + 8.2, 0], 2.6, 0.12, 4); bar(o, [0, top + 8, 0], [0, top + 13, 0], 0.10, 0.04, 5); });
  } else if (style === 'brick') {
    const low = 8 * floor, cutX = -bay, cutZ = 2 * bay;
    block(w, d, -2, low);
    slab(MATTER.facade, [-w, cutX], [low, top], [-d, cutZ]);
    slab(MATTER.trim, [-w - 0.42, cutX + 0.42], [top - 0.3, top + 0.12], [-d - 0.42, cutZ + 0.42]); slab(MATTER.trim, [-w - 0.1, cutX + 0.1], [top + 0.12, top + 0.8], [-d - 0.1, -d + 0.2]);
    slab(MATTER.trim, [cutX - 0.2, cutX + 0.1], [top + 0.12, top + 0.8], [-d, cutZ]); slab(MATTER.trim, [-w - 0.1, -w + 0.2], [top + 0.12, top + 0.8], [-d, cutZ]);
    tank(-w * 0.6, top, -d * 0.2); tank(w * 0.55, low, d * 0.35);
    slab(MATTER.metal, [w * 0.2, w * 0.4], [low + 0.2, low + 1.7], [-d * 0.6, -d * 0.35]); slab(MATTER.trim, [w * 0.1, w * 0.45], [low, low + 2.8], [d * 0.0, d * 0.3]);
    // escaliers de secours, un par façade : paliers, garde-corps, volées en zigzag
    faces(w, d, (put, _, side) => {
      const c = side < 2 ? 3 * bay : -bay, last = 7;
      for (let f = 1; f <= last; f++) {
        const y = f * floor + 0.35;
        put(MATTER.metal, [c - 2.3, c + 2.3], [y - 0.07, y], [0.05, 1.15]);
        put(MATTER.rail, [c - 2.3, c + 2.3], [y, y + 0.95], [1.12, 1.15]); put(MATTER.metal, [c - 2.3, c + 2.3], [y + 0.93, y + 0.99], [1.10, 1.17]);
        for (const e of [-2.3, 2.26]) put(MATTER.rail, [c + e, c + e + 0.04], [y, y + 0.95], [0, 1.15]);
        if (f < last) for (let k = 0; k < 12; k++) { const t = k / 12, x = (f % 2 ? -1 : 1) * (1.7 - 3.4 * t); put(MATTER.metal, [c + x - 0.17, c + x + 0.17], [y + t * floor, y + t * floor + 0.30], [0.42, 1.0]); }
      }
    });
    // enseigne verticale en drapeau, à l'angle
    slab(MATTER.sign, [w + 0.5, w + 2.5], [low - 12.4, low - 1.2], [-d + 0.4, -d + 0.75]);
    add(MATTER.metal, o => { for (const y of [low - 11.5, low - 2]) bar(o, [w, y, -d + 0.57], [w + 0.6, y, -d + 0.57], 0.06, 0.06, 4); });
  } else {
    const steps: [number, number, number, number][] = kind === 4 ? [[w, d, 0, 21]] : [[w, d, 0, 14], [w - 2 * bay, d - bay, 14, 21], [w - 4 * bay, d - 3 * bay, 21, 25]];
    for (const [sx, sz, f0, f1] of steps) {
      block(sx, sz, f0 ? f0 * floor : -2, f1 * floor);
      // raidisseurs verticaux toutes les deux travées
      faces(sx, sz, (put, half) => { for (let x = -half; x <= half + 0.01; x += 2 * bay) put(MATTER.metal, [Math.max(-half, x - 0.07), Math.min(half, x + 0.07)], [f0 ? f0 * floor : -2, f1 * floor], [0, 0.38]); });
    }
    const [sx, sz] = steps[steps.length - 1];
    roof(top, sx, sz); add(MATTER.metal, o => { bar(o, [0, top + 3, 0], [0, top + 7, 0], 0.16, 0.08, 6); });
    for (const x of [-0.55, 0.62]) add(MATTER.trim, o => o.push(...blob(5, 10, (q: P3): P3 => [sx * x + q[0] * 0.8, top + 1.9 + q[1] * 0.8, -sz * 0.45 + q[2] * 0.3])));
  }
  return new Float32Array(out);
}

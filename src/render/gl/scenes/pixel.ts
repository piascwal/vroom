// Pixel World : un monde en cubes d'un mètre, aux textures de seize carreaux par bloc.
import type { SceneSpec } from '../road-scene';
import { block, blocks } from '../voxels';
import { PIXEL_LOOK } from './pixel-look';
import { KINDS, glowsOf, terrainOf, thingsOf, type Kind } from './pixel-terrain';

const mesh = (build: (out: number[]) => void): Float32Array => { const out: number[] = []; build(out); return new Float32Array(out); };

// matières, dans l'ordre de `skin` (pixel-look.ts) ; 0 est la matière propre de l'objet
const LEAF = 1, HIDE = 2, SPOT = 3, MUZZLE = 4, HORN = 5, PIG = 6, SNOUT = 7, EYE = 8, SKIN = 9, HAIR = 10, SHIRT = 11, SLEEVE = 12, JEANS = 13, FLAME = 14;

const MESHES: Record<Kind, () => Float32Array> = {
  oak: () => tree(4, 2), tall: () => tree(6, 3), small: () => tree(3, 1),
  cow: () => mesh(o => {
    for (const x of [-0.36, 0.10]) for (const z of [-0.80, 0.42]) block(o, [x, x + 0.26], [0, 0.52], [z, z + 0.26], SPOT);
    block(o, [-0.42, 0.42], [0.50, 1.24], [-0.95, 0.72], HIDE);
    for (const x of [-0.43, 0.40]) { block(o, [x, x + 0.03], [0.74, 1.16], [-0.72, -0.30], SPOT); block(o, [x, x + 0.03], [0.60, 1.05], [0.10, 0.46], SPOT); }
    block(o, [-0.25, 0.30], [1.22, 1.255], [-0.50, 0.20], SPOT);
    block(o, [-0.27, 0.27], [0.86, 1.42], [0.68, 1.10], SPOT); block(o, [-0.18, 0.18], [0.86, 1.08], [1.10, 1.18], MUZZLE);
    for (const x of [-0.33, 0.27]) { block(o, [x, x + 0.06], [1.34, 1.54], [0.84, 0.92], HORN); }
    for (const x of [-0.24, 0.14]) block(o, [x, x + 0.10], [1.18, 1.26], [1.10, 1.105], HIDE);
  }),
  pig: () => mesh(o => {
    for (const x of [-0.30, 0.06]) for (const z of [-0.52, 0.20]) block(o, [x, x + 0.24], [0, 0.34], [z, z + 0.22], SNOUT);
    block(o, [-0.32, 0.32], [0.32, 0.88], [-0.60, 0.48], PIG); block(o, [-0.25, 0.25], [0.42, 0.94], [0.44, 0.86], PIG);
    block(o, [-0.13, 0.13], [0.50, 0.70], [0.86, 0.94], SNOUT);
    for (const x of [-0.23, 0.13]) { block(o, [x, x + 0.10], [0.72, 0.80], [0.86, 0.865], EYE); block(o, [x, x + 0.10], [0.94, 1.02], [0.56, 0.66], SNOUT); }
  }),
  villager: () => mesh(o => {
    for (const x of [-0.24, 0.005]) block(o, [x, x + 0.235], [0, 0.80], [-0.12, 0.12], JEANS);
    block(o, [-0.24, 0.24], [0.80, 1.44], [-0.13, 0.13], SHIRT);
    for (const x of [-0.44, 0.245]) { block(o, [x, x + 0.195], [1.02, 1.42], [-0.11, 0.11], SLEEVE); block(o, [x, x + 0.195], [0.78, 1.02], [-0.11, 0.11], SKIN); }
    block(o, [-0.23, 0.23], [1.44, 1.80], [-0.23, 0.23], SKIN); block(o, [-0.245, 0.245], [1.76, 1.92], [-0.245, 0.245], HAIR); block(o, [-0.245, 0.245], [1.55, 1.78], [-0.25, 0.02], HAIR);
    for (const x of [-0.15, 0.06]) block(o, [x, x + 0.09], [1.60, 1.67], [0.23, 0.235], EYE);
  }),
  torch: () => mesh(o => { block(o, [-0.0625, 0.0625], [0, 1.5], [-0.0625, 0.0625], 0); block(o, [-0.0875, 0.0875], [1.5, 1.675], [-0.0875, 0.0875], FLAME); }),
  fence: () => mesh(o => {
    for (const z of [-1.5, 0, 1.5]) block(o, [-0.125, 0.125], [0, 1.25], [z - 0.125, z + 0.125], 0);
    for (const y of [0.45, 0.88]) block(o, [-0.065, 0.065], [y, y + 0.19], [-1.5, 1.5], 0);
  }),
  cobble: () => blocks([[0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0]]),
};

/** Arbre : un fût d'un bloc, deux larges rangs de feuilles, puis une croix au sommet. */
function tree(trunk: number, spread: number): Float32Array {
  const list: [number, number, number, number][] = [], r = Math.min(spread, 2);
  for (let y = 0; y <= trunk; y++) list.push([0, y, 0, 0]);
  const layer = (y: number, w: number, corners: boolean): void => {
    for (let x = -w; x <= w; x++) for (let z = -w; z <= w; z++) if ((corners || Math.abs(x) !== w || Math.abs(z) !== w) && (x || z || y > trunk)) list.push([x, y, z, LEAF]);
  };
  for (let y = trunk - (spread > 2 ? 2 : 1); y <= trunk; y++) layer(y, r, y < trunk && spread === 2);
  layer(trunk + 1, 1, spread > 1); layer(trunk + 2, spread > 1 ? 1 : 0, false);
  return blocks(list);
}

export function createScene(): SceneSpec {
  const range: Record<Kind, number> = { oak: 640, tall: 640, small: 640, cow: 260, pig: 220, villager: 220, torch: 300, fence: 300, cobble: 300 };
  return {
    look: PIXEL_LOOK,
    sun: { az: -25 * Math.PI / 180, el: 36 * Math.PI / 180 },
    terrain: terrainOf,
    plants: [], plantsOf: () => [],
    solids: KINDS.map(kind => ({ mesh: MESHES[kind](), range: range[kind], shadow: true, spotsOf: (chunk: number) => thingsOf(chunk).filter(t => t.kind === kind) })),
    glows: { range: 300, spotsOf: glowsOf },
    shadow: { half: 62, depth: 110, ahead: 50 },
    particles: { count: 0, tint: [1, 1, 1], fall: 0 },
  };
}

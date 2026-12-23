// Ville de nuit : voie rapide sur viaduc, bordée de lampadaires, au milieu des immeubles.
import type { SceneSpec } from '../road-scene';
import { buildingMesh } from '../buildings';
import { bar, box, type P3 } from '../solids';
import { CITY_LOOK } from './city-look';
import { LAMP_EVERY, LAMP_LAT, LAMP_Y, PANEL, TOWERS, WALL_LAT, gantriesOf, glowsOf, groundHeight, lampsOf, towersOf, wallsOf } from './city-terrain';
import skylineUrl from '../../../assets/gratte-ciel.webp';

const mesh = (build: (out: number[]) => void): Float32Array => { const out: number[] = []; build(out); return new Float32Array(out); };

export function createScene(): SceneSpec {
  return {
    look: CITY_LOOK,
    sun: { az: -20 * Math.PI / 180, el: 14 * Math.PI / 180 },   // dernière lueur du couchant, sans ombre portée
    panorama: { url: skylineUrl, height: 512 / 8192 * Math.PI * 2 },
    ground: groundHeight,
    cover: () => 0,
    plants: [], plantsOf: () => [],
    // l'ordre fixe `uKind` dans city-look.ts : mur, lampadaire, portique, puis les immeubles
    solids: [
      { mesh: mesh(o => { box(o, [-0.14, 0.14], [-0.5, 0.95], [-PANEL / 2, PANEL / 2]); box(o, [0.14, 0.6], [-1.4, -0.1], [-PANEL / 2, PANEL / 2]); }), range: 660, behind: 10, spotsOf: wallsOf },
      { mesh: mesh(lamp), range: 460, behind: LAMP_EVERY, spotsOf: lampsOf },
      { mesh: mesh(gantry), range: 560, spotsOf: gantriesOf },
      ...TOWERS.map((_, kind) => ({ mesh: buildingMesh(kind), range: 660, behind: 60, spotsOf: (chunk: number) => towersOf(chunk).filter(t => t.kind === kind) })),
    ],
    glows: { range: 640, spotsOf: glowsOf },
    shadow: { half: 40, depth: 60 },
    particles: { count: 40, tint: [0.42, 0.32, 0.24], fall: 0.03 },
  };
}

function lamp(out: number[]): void {
  const reach = WALL_LAT - LAMP_LAT;
  bar(out, [0, 0.9, 0], [0, 9.2, 0], 0.10, 0.065, 8);
  const curve: P3[] = [[0, 9.2, 0], [-0.10, 9.62, 0], [-0.45, 9.84, 0], [-1.0, 9.90, 0], [-reach + 0.3, 9.84, 0]];
  for (let i = 1; i < curve.length; i++) bar(out, curve[i - 1], curve[i], 0.05, 0.05, 6);
  box(out, [-reach - 0.38, -reach + 0.38], [LAMP_Y, LAMP_Y + 0.13], [-0.15, 0.15]);
}

/** Portique de signalisation à deux panneaux, poutre en treillis. */
function gantry(out: number[]): void {
  for (const x of [-6.3, 6.3]) box(out, [x - 0.2, x + 0.2], [-2, 7.7], [-0.2, 0.2]);
  for (const y of [7.0, 7.7]) for (const z of [-0.2, 0.2]) bar(out, [-6.3, y, z], [6.3, y, z], 0.06, 0.06, 5);
  for (let k = 0; k < 14; k++) for (const z of [-0.2, 0.2]) bar(out, [-6.3 + k * 0.9, k % 2 ? 7.0 : 7.7, z], [-5.4 + k * 0.9, k % 2 ? 7.7 : 7.0, z], 0.032, 0.032, 4);
  for (const [a, b] of [[-3.7, -0.25], [0.25, 3.7]]) box(out, [a, b], [5.3, 7.15], [-0.34, -0.26]);
}
